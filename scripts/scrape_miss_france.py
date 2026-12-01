#!/usr/bin/env python3
"""
Ajoute à la galerie de chaque candidate les photos d'un diaporama Gala
(Miss France 2027 : 62 photos, 2 par candidate, pas dans l'ordre).

Les photos déjà présentes (portrait <id>.webp et photo en pied <id>-full.webp, produites par
prep_data.py) ne sont pas touchées. Le script :
  1. associe chaque photo du diaporama à sa candidate (par la région, sinon par le nom) ;
  2. télécharge la version d'origine et l'enregistre en WebP : public/candidates/<année>/<id>-gala-<n>.webp ;
  3. met à jour le champ "gallery" de src/data/editions/<année>/candidates.json :
     [photo en pied, photos Gala...]. Relancer le script est sans risque (il réécrit les mêmes fichiers).

Usage (depuis la racine du projet) :
    pip install requests beautifulsoup4 pillow
    python scripts/scrape_miss_france.py [--dry-run]
"""
import io
import json
import re
import sys
import time
import unicodedata
from pathlib import Path

import requests
from bs4 import BeautifulSoup
from PIL import Image

EDITION = "2027"
URL = ("https://photo.gala.fr/l_actu/news_de_stars/"
       "photos-miss-france-2027-decouvrez-les-31-candidates-en-maillot-de-bain-20261123")
PHOTOS_PER_CANDIDATE = 2
WIDTH = 700      # même gabarit que les photos en pied
QUALITY = 78

ROOT = Path(__file__).resolve().parent.parent
IMG_DIR = ROOT / "public" / "candidates" / EDITION
JSON_PATH = ROOT / "src" / "data" / "editions" / EDITION / "candidates.json"

# Le diaporama est une liste <ol class="fig-slideshow-expanded__slides"> (et non un div).
SELECTOR = ".fig-slideshow-expanded__slides figure.fig-slideshow-expanded__figure"

HEADERS = {
    "User-Agent": ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                   "(KHTML, like Gecko) Chrome/131.0 Safari/537.36"),
    "Accept-Language": "fr-FR,fr;q=0.9",
    "Referer": "https://photo.gala.fr/",
}

# Libellés Gala qui diffèrent de candidates.json (clé normalisée -> id de la candidate)
REGION_ALIASES = {
    "saintmartinsaintbarth": "saint-martin-et-saint-barthelemy",
    "saintmartinsaintbarthelemy": "saint-martin-et-saint-barthelemy",
}

# "Nom (Miss Région) - photo 3"  ou  "Nom, Miss Région lors du ..."
RE_PAREN = re.compile(r"^\s*(?P<nom>.+?)\s*\(\s*Miss\s+(?P<region>.+?)\s*\)")
RE_COMMA = re.compile(r"^\s*(?P<nom>.+?),\s*Miss\s+(?P<region>.+?)\s+lors\b")


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", s.lower())


def parse_label(text: str):
    for rx in (RE_PAREN, RE_COMMA):
        m = rx.search(text or "")
        if m:
            return m["nom"].strip(), m["region"].strip()
    return None, None


def make_matcher(candidates):
    by_region = {norm(c["region"]): c["id"] for c in candidates}
    by_region.update(REGION_ALIASES)
    by_name = {norm(c["name"]): c["id"] for c in candidates}

    def match(nom, region):
        if region and norm(region) in by_region:
            return by_region[norm(region)]
        # Repli par le nom : exact, puis préfixe ("Margot Ferré" -> "Margot Ferré Bernard")
        n = norm(nom or "")
        if n in by_name:
            return by_name[n]
        hits = {cid for key, cid in by_name.items() if n and (key.startswith(n) or n.startswith(key))}
        return hits.pop() if len(hits) == 1 else None

    return match


def srcset_urls(srcset: str):
    """URLs d'un srcset, de la plus large à la plus petite."""
    items = []
    for part in (srcset or "").split(","):
        bits = part.strip().split()
        if not bits:
            continue
        w = int(bits[1][:-1]) if len(bits) > 1 and bits[1].endswith("w") else 0
        items.append((w, bits[0]))
    return [u for _, u in sorted(items, reverse=True)]


def candidate_urls(fig):
    """URLs à essayer, de la meilleure qualité à la plus sûre, et l'image du diaporama."""
    img = fig.select_one("img.fig-slideshow-expanded__figure-photo") or fig.find("img")
    if img is None:
        return [], None
    urls = srcset_urls(img.get("srcset") or img.get("data-srcset") or "")
    if not urls and img.get("src"):
        urls = [img["src"]]
    out = []
    if urls:
        # Le CDN redimensionne via /media/cms/<L>x/... : on tente d'abord la largeur d'origine.
        container = fig.select_one(".fig-slideshow-expanded__figure-container")
        m = re.search(r"max-width:\s*(\d+)px", container.get("style", "") if container else "")
        if m and re.search(r"/media/cms/\d+x/", urls[0]):
            out.append(re.sub(r"/media/cms/\d+x/", f"/media/cms/{m[1]}x/", urls[0]))
        out += urls
    return list(dict.fromkeys(out)), img


def fetch_image(session, urls):
    for u in urls:
        try:
            r = session.get(u, timeout=30)
            if r.ok and r.headers.get("content-type", "").startswith("image/"):
                return Image.open(io.BytesIO(r.content)), u
        except (requests.RequestException, OSError):
            pass
    return None, None


def main():
    dry_run = "--dry-run" in sys.argv
    data = json.loads(JSON_PATH.read_text("utf-8"))
    candidates = data["candidates"]
    match = make_matcher(candidates)

    s = requests.Session()
    s.headers.update(HEADERS)
    page = s.get(URL, timeout=30)
    page.raise_for_status()
    # Les octets bruts : BeautifulSoup lit l'encodage dans la page (sinon les accents sont perdus).
    soup = BeautifulSoup(page.content, "html.parser")
    figs = soup.select(SELECTOR)
    print(f"{len(figs)} photos dans le diaporama")

    # 1. Associer toutes les photos avant de télécharger quoi que ce soit
    found = {c["id"]: [] for c in candidates}
    unmatched = []
    for i, fig in enumerate(figs, 1):
        urls, img = candidate_urls(fig)
        nom, region = parse_label(img.get("alt", "") if img else "")
        if not region:
            nom, region = parse_label(fig.get("aria-label", ""))
        cid = match(nom, region)
        if not cid or not urls:
            unmatched.append(f"[{i:02}] {nom!r} / {region!r}")
            continue
        found[cid].append((i, urls))

    problems = [f"{cid} : {len(v)} photo(s)" for cid, v in found.items() if len(v) != PHOTOS_PER_CANDIDATE]
    if unmatched or problems:
        print("Non associées :", *unmatched, sep="\n  ")
        print(f"Candidates sans exactement {PHOTOS_PER_CANDIDATE} photos :", *problems, sep="\n  ")
        sys.exit(1)
    for c in candidates:
        print(f"  {c['region']:<34} photos n° {', '.join(str(i) for i, _ in found[c['id']])}")
    if dry_run:
        return

    # 2. Télécharger et convertir
    for c in candidates:
        gallery = [c["photoFull"]]
        for n, (i, urls) in enumerate(found[c["id"]], 1):
            im, used = fetch_image(s, urls)
            if im is None:
                sys.exit(f"Échec du téléchargement de la photo n° {i} ({c['region']})")
            im = im.convert("RGB")
            im.thumbnail((WIDTH, 10_000))
            fname = f"{c['id']}-gala-{n}.webp"
            im.save(IMG_DIR / fname, "WEBP", quality=QUALITY, method=6)
            gallery.append(f"/candidates/{EDITION}/{fname}")
            print(f"  ✓ {c['region']} : photo n° {i} -> {fname} ({im.width}×{im.height})")
            time.sleep(0.3)
        c["gallery"] = gallery

    # 3. Mettre à jour candidates.json
    JSON_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", "utf-8")
    print(f"\n{len(candidates)} galeries écrites dans {JSON_PATH.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
