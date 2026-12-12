# Spécification — Pronos Miss

Web app privée (PWA) de pronostics pour l'élection Miss France, entre amis. Chaque groupe d'amis crée sa **party** pour l'édition de l'année, et l'app fonctionne sans intervention du porteur du projet d'une année sur l'autre.
Première édition : **Miss France 2027**, diffusée le **samedi 12 décembre 2026** sur TF1. L'app doit être en ligne au plus tard le 5 décembre.

## Vocabulaire
- **Édition** : une année de Miss France (2027, 2028…). Son titre, sa date et ses candidates sont **embarqués dans l'app** (`src/data/editions/<année>/`), pas dans Firestore.
- **Party** : un groupe d'amis qui joue ensemble une édition. Elle est créée par un joueur, qui en devient l'**admin**, et on la rejoint avec un **code d'invitation**.
- **Super admin** : le porteur du projet (document `admins/{uid}`). Il voit et gère toutes les parties, mais l'app n'a pas besoin de lui pour fonctionner.

## Règles du jeu
- N'importe quel joueur connecté peut **créer une party** pour l'édition en cours. Il en devient l'admin et membre, et l'app génère un **code unique** de 6 caractères (sans 0/O ni 1/I/L).
- Les autres **rejoignent avec ce code** (saisi, ou via le lien `/rejoindre/<code>`). Tous les membres voient le code pour pouvoir inviter d'autres amis.
- Un joueur peut appartenir à plusieurs parties. Il a **un prono par party** : chaque party est un jeu indépendant.
- Chaque joueur choisit **une** candidate, celle qu'il voit gagner. Le choix est **modifiable tant que l'admin de la party n'a pas fermé les pronos**. Chaque changement est enregistré dans un historique horodaté par le serveur, qu'on ne peut ni modifier ni supprimer.
- **Avant la fermeture**, un joueur ne voit que son propre prono. Ceux des autres sont illisibles **pour tout le monde, admin de la party et super admin compris** (l'admin joue aussi). C'est garanti par les règles Firestore.
- **Après la fermeture**, tous les pronos et tous les historiques de la party deviennent visibles de ses membres (révélation), et plus aucune écriture de prono n'est possible.
- Pendant l'émission, **l'admin de la party** saisit le **top 12**, puis le **top 5**, puis le **podium** (gagnante, 1re dauphine, 2e dauphine). Chaque party a ses propres résultats. Chaque joueur voit si sa candidate est "en course" ou "éliminée".
- Trophées : 🥇 si ta candidate est élue, 🥈 si elle est 1re dauphine, 🥉 si elle est 2e dauphine. Sinon, rien. Les trophées sont conservés **sur toutes les parties de toutes les éditions** et affichés sur le profil.

## Phases d'une party (`status`)
`open` (pronos ouverts) → `closed` (fermés et révélés, émission en cours) → `finished` (podium saisi, trophées attribués).
Seuls l'admin de la party et le super admin changent de phase. Le retour en arrière est permis, mais **chaque changement de phase est journalisé** (de, vers, par qui, heure serveur) dans un journal immuable que tous les membres voient (« Olga a rouvert les pronos à 21h04 »).
Les résultats ne se saisissent qu'en phase `closed`. Une fois la soirée terminée (`finished`), ils sont figés : pour corriger le podium, donc les trophées, l'admin revient d'abord à la soirée en cours, ce qui est journalisé. La page de gestion affiche alors les résultats en lecture seule, avec le bouton « Revenir à la soirée en cours ».
En base, une party supprimée garde le statut `deleted` (pierre tombale, voir plus bas) : ce n'est pas une phase, l'app la traite comme inexistante.

## Vie d'une party
- **Quitter** : n'importe quel membre peut quitter la party quand il veut, après une **popup de confirmation**. Son prono reste dans la party : s'il revient avec le code, il le retrouve. L'admin ne peut pas quitter sans avoir d'abord transmis son rôle.
- **Transmettre le rôle d'admin** : l'admin (ou le super admin) désigne un autre membre comme admin. C'est journalisé (« Olga a passé la main à Alice »). L'ancien admin reste membre, sans droits d'admin.
- **Supprimer la party** : l'admin (ou le super admin), avec une **double confirmation à la GitHub** : une fenêtre explique les conséquences (tous les membres perdent l'accès, les trophées de cette party disparaissent, c'est définitif) et demande de recopier la phrase `je confirme la suppression de la party` dans un champ ; le bouton reste désactivé tant que la phrase ne correspond pas (majuscules et espaces en trop tolérés). Dans la même écriture, toutes les adhésions sont supprimées, le code est libéré (il peut resservir à une autre party) et la party devient une **pierre tombale** : son document reste, avec le statut `deleted`, pour que personne ne puisse recréer une party avec le même identifiant et récupérer ses anciennes adhésions, son journal ou ses pronos. Une party supprimée n'accepte plus aucune écriture et n'est plus lisible que par le super admin (sauvegarde) ; elle disparaît des écrans de tous, `/admin` compris.
- **Retirer un membre** : l'admin (ou le super admin), avec une popup de confirmation. L'admin ne peut pas être retiré.
- **Changer le code** : l'admin (ou le super admin) génère un nouveau code, avec une popup de confirmation. L'ancien code et l'ancien lien cessent aussitôt de marcher ; les membres actuels restent. À utiliser si un lien a fuité.
- **Pas de validation des membres** : avoir le code suffit pour entrer. Contre les bots, Firebase App Check refuse les requêtes qui ne viennent pas de l'app.
- **Sauvegarde** : le super admin télécharge en un clic, depuis `/admin`, un fichier JSON avec les profils et, pour chaque party, les membres, le journal, les résultats, et les pronos et historiques si elle est fermée. Les parties supprimées y figurent (statut `deleted`), sans leurs pronos. À faire après chaque soirée.

## Comptes
- Connexion **Google** (OAuth) ou **email + mot de passe**, avec "mot de passe oublié" (email Firebase natif). Les deux sont gratuits sur le plan Spark.
- Sur iOS en mode installé (standalone), la popup est peu fiable : il faut utiliser `signInWithRedirect` sur mobile et `signInWithPopup` sur desktop. `authDomain` doit être le domaine d'hébergement Firebase (`missfrancebet.web.app`), pour éviter les problèmes de cookies tiers sur Safari.
- Après la première connexion, l'onboarding demande un **pseudo** (2 à 20 caractères, unique, sans « / » ni caractère invisible ou de contrôle : retour à la ligne, espace de largeur nulle…) et propose une **photo facultative** : « Parcourir » (galerie ou fichiers) ou « Prendre une photo » (appareil photo frontal, sur mobile seulement). Sans photo, l'avatar affiche l'initiale du pseudo. La photo est recadrée en carré de 256 px et compressée dans le navigateur (WebP, ou JPEG sur Safari), puis rangée dans le profil : pas de Storage, 0 €.
- Les profils ne sont lisibles que **par uid** (on connaît celui de ses partenaires de party) : un inscrit ne peut pas parcourir tous les profils et leurs photos. Seul le super admin peut les lister. Un pseudo ne mène pas non plus à un uid : `usernames/{pseudo}` n'est lisible que s'il est libre ou si c'est le sien (un refus signifie « déjà pris »).
- Super admin : un document `admins/{uid}` créé à la main dans la console Firebase. Aucune interface ne permet de le devenir.

## Écrans (routes)
| Route | Contenu |
|---|---|
| `/connexion` | Google + email/mot de passe, création de compte, mot de passe oublié |
| `/bienvenue` | Onboarding : pseudo + photo facultative (une seule fois) |
| `/rejoindre/:code?` | Saisie du code d'une party ; `/rejoindre/K7QMZ3` = lien d'invitation, code pré-rempli. Si on n'est pas connecté, on y revient après la connexion |
| `/parties` | Mes parties de l'édition en cours (et des précédentes) : choisir la **party active**, **créer** une party (nom), **rejoindre** avec un code, **quitter** une party (popup de confirmation). Chaque carte montre **mon prono** dans la party (vignette, écharpe ; statut ou trophée après la fermeture) |
| `/` | Accueil : la date de l'émission, un compte à rebours, une description du jeu (les étapes), un bouton vers `/parties` (« Voir mes parties », ou « Créer ou rejoindre une party » sans party) |
| `/candidates` | Grille des candidates de l'édition, ma candidate (dans la party active) mise en avant, statut en course ou éliminée une fois les pronos fermés |
| `/candidates/:id` | Fiche (photo en pied, âge, taille, origine, profession, passions, Instagram) et bouton "Choisir Miss <Région>" (désactivé si fermé ou sans party) |
| `/soiree` | Party active. Avant la fermeture : le nombre de joueurs ayant pronostiqué (sans dire qui a choisi quoi) et le code d'invitation à partager. Après : le prono de chaque joueur sous forme d'écharpe, le statut en direct, le nombre de changements d'avis et l'historique dépliable ; puis le podium et les trophées. Le journal des phases. Bouton « Gérer la party » si j'en suis l'admin |
| `/soiree/gestion` | Admin de la party active (ou super admin) : renommer, changer de phase (fermer, rouvrir, terminer), saisir top 12 / top 5 / podium, retirer un membre, **transmettre le rôle d'admin**, code d'invitation à partager et **changer le code**, **supprimer la party** (double confirmation, phrase à recopier) |
| `/profil` | Pseudo et photo (modifiables, photo retirable), mes trophées de toutes les parties et éditions, déconnexion |
| `/admin` | Super admin uniquement : liste de toutes les parties (édition, nom, admin, nombre de membres, phase), accès à la gestion de n'importe laquelle, bouton **« Télécharger une sauvegarde »** |
| — | Bandeau "Installer l'app" : un tuto en 3 étapes sur iOS Safari (Partager → Sur l'écran d'accueil), le prompt natif sur Android |

La **party active** est mémorisée sur l'appareil (`useActivePartyId`). Si elle n'est plus valide, l'app prend la plus récente de l'édition en cours.

## Modèle de données Firestore
```
admins/{uid}                                   {}  (super admin, créé à la main)
users/{uid}                                    displayName, displayNameLower, photo (data URL WebP/JPEG ou null), createdAt  (get par uid ; list : super admin)
usernames/{displayNameLower}                   uid   (unicité des pseudos ; get seulement d'un pseudo libre ou du sien, pas de list)
partyCodes/{CODE}                              partyId, editionId  (l'id EST le code : unicité ; get seulement, pas de list)
parties/{p}                                    editionId, name, ownerUid, code, status ('open' | 'closed' | 'finished' | 'deleted'), eventCount, createdAt, deletedAt (pierre tombale seulement)
parties/{p}/members/{uid}                      uid, editionId, joinedAt, hasPicked  (aucun code stocké)
parties/{p}/joinProofs/{uid}                   code  (preuve écrite avec l'adhésion, comparée à parties/{p}.code ; illisible par tous ; supprimée aussitôt)
parties/{p}/events/{n}                         type ('status' | 'owner'), from, to, by, at (== request.time)  (journal immuable, n = eventCount)
parties/{p}/picks/{uid}                        candidateId, changeCount, updatedAt (== request.time)
parties/{p}/pickHistory/{uid}_{changeCount}    uid, candidateId, changeCount, at (== request.time)
parties/{p}/results/live                       top15: id[] (≤ 12, le top 12 ; nom historique) | null, top5: id[] (≤ 5) | null, winner, firstRunnerUp, secondRunnerUp (id | null), updatedAt (== request.time)  (écrit seulement en phase closed)
```
- **Créer une party** = un batch : `parties/{p}` + `partyCodes/{code}` + `members/{créateur}`. Si le code existe déjà, l'écriture est refusée et l'app en tire un autre.
- **Rejoindre** = lire `partyCodes/{code}`, puis un batch `joinProofs/{moi}` + `members/{moi}` ; les règles comparent la preuve au code de la party.
- **Changer de phase** ou **transmettre le rôle d'admin** = un batch : `parties/{p}` (status ou ownerUid, eventCount + 1) + `events/{eventCount}`. Jamais les deux à la fois.
- **Supprimer** = un batch : suppression de toutes les adhésions et de `partyCodes/{code}`, et mise à jour de `parties/{p}` en pierre tombale (`status: 'deleted'`, `deletedAt` = heure serveur, aucun autre champ modifié). Le document n'est jamais supprimé (les règles l'interdisent) : son id reste pris, donc impossible de recréer la party et de retrouver ses anciennes adhésions, son journal ou ses pronos. Une pierre tombale n'accepte plus aucune écriture, ni sur elle ni dans ses sous-collections (seule une adhésion restée là peut encore être retirée) ; elle n'est lisible que par le super admin, et ses pronos par personne. Les pronos, l'historique et le journal restent en base, inaccessibles.
- **Résultats** : chaque élément est un id de candidate (`^[a-z0-9-]{1,64}$`), les listes sont sans doublon, et l'écriture n'est permise qu'en phase `closed` (par l'admin de la party ou le super admin).
- Un prono s'écrit en **batch** : `picks/{uid}` et `pickHistory/{uid}_{n}` ensemble, plus `members/{uid}.hasPicked`. Les règles imposent la cohérence avec `getAfter`/`existsAfter` : `changeCount` augmente de 1 exactement, la candidate est la même et l'horodatage est `request.time`.
- Les candidates étant embarquées, les règles ne vérifient que le format de `candidateId` ; l'app vérifie qu'elle existe. Un id inventé ne ferait gagner aucun trophée.
- Statut d'une candidate, calculé côté client :
  - `open` : neutre ;
  - après la fermeture, avant le top 12 : en course ;
  - top 12 saisi : éliminée si absente du top 12 ;
  - top 5 saisi : éliminée si absente du top 5 ;
  - podium saisi : 1re, 2e ou 3e place, les autres éliminées.
- Les trophées sont calculés côté client à partir de `picks` et `results`, sur toutes les parties `finished` dont l'utilisateur est membre (requête collection group sur `members.uid`).

## Données et assets
- `src/data/editions/2027/edition.json` : titre et date de l'émission (écrit à la main, une fois par an).
- `src/data/editions/2027/candidates.json` : les 31 candidates (généré par `scripts/prep_data.py`, ne pas modifier à la main).
- `public/candidates/2027/<id>.webp` (portrait 600 × 1066, soit 9:16) et `<id>-full.webp` (photo en pied, 700 × 1244) : générés. Toutes les têtes sont en haut de l'image : les vignettes recadrent avec `object-fit: cover; object-position: top`.
- Rien n'est importé dans Firestore. L'édition la plus récente embarquée est l'**édition en cours**.

## Contraintes
- **0 €** : Firebase plan Spark (Auth, Firestore, Hosting). Aucune Cloud Function, aucun Storage.
- Stack : Vite, React, TypeScript strict, react-router, Firebase JS SDK modulaire, vite-plugin-pwa. CSS natif avec custom properties (tokens de `docs/DESIGN.md`), sans framework UI.
- Pages non indexées (`<meta name="robots" content="noindex">` et `robots.txt` qui bloque tout).
- Accessibilité : focus visible, cibles tactiles de 44 px minimum, `prefers-reduced-motion` respecté.
- Langue de l'interface : français, tutoiement.
