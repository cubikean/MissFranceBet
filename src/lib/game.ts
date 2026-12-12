// Fonctions pures de la logique de jeu (testées dans game.test.ts, sans Firebase).
import type { CandidateStatus, Party, Pick, Results, Trophy } from './types'

/**
 * Nombre de candidates retenues au premier tour (top 12 depuis 2027, top 15 avant).
 * Le champ Firestore garde son nom historique `top15` ; la limite est aussi dans firestore.rules.
 */
export const FIRST_ROUND_SIZE = 12

/**
 * Top 12 annoncé en direct le 12/12/2026 (Miss France 2027). Le format est passé de 15 à 12 le
 * soir même : des parties avaient déjà enregistré 15 candidates. Leur liste est remplacée par
 * celle-ci à la lecture (voir firstRound), sans réécrire Firestore.
 */
export const ANNOUNCED_FIRST_ROUND: readonly string[] = [
  'bretagne',
  'provence',
  'roussillon',
  'normandie',
  'nord-pas-de-calais',
  'guyane',
  'ile-de-france',
  'franche-comte',
  'saint-martin-et-saint-barthelemy',
  'auvergne',
  'cote-d-azur',
  'rhone-alpes',
]

/** Top 12 tel qu'il doit s'afficher : un ancien top 15 (trop long) devient le top 12 annoncé. */
export function firstRound(saved: string[] | null): string[] | null {
  if (!saved || saved.length <= FIRST_ROUND_SIZE) return saved
  return [...ANNOUNCED_FIRST_ROUND]
}

export const EMPTY_RESULTS: Results = {
  top15: null,
  top5: null,
  winner: null,
  firstRunnerUp: null,
  secondRunnerUp: null,
  updatedAt: null,
}

/** Le podium est considéré comme saisi dès que la gagnante l'est. */
export function hasPodium(results: Results | null): boolean {
  return !!results?.winner
}

/**
 * Statut d'une candidate pour l'affichage (voir SPEC.md) :
 * open → neutral ; fermé → inRace, puis éliminée selon top 12 (champ top15) / top 5 / podium.
 */
export function candidateStatus(
  candidateId: string,
  party: { status: Party['status'] } | null,
  results: Results | null,
): CandidateStatus {
  if (!party || party.status === 'open') return 'neutral'
  const r = results ?? EMPTY_RESULTS
  if (hasPodium(r)) {
    if (r.winner === candidateId) return 'winner'
    if (r.firstRunnerUp === candidateId) return 'firstRunnerUp'
    if (r.secondRunnerUp === candidateId) return 'secondRunnerUp'
    return 'eliminated'
  }
  if (r.top5 && r.top5.length > 0) return r.top5.includes(candidateId) ? 'inRace' : 'eliminated'
  if (r.top15 && r.top15.length > 0) return r.top15.includes(candidateId) ? 'inRace' : 'eliminated'
  return 'inRace'
}

/** Trophée gagné par un prono : or si élue, argent si 1re dauphine, bronze si 2e dauphine. */
export function trophyFor(
  pick: { candidateId: Pick['candidateId'] } | null,
  results: Results | null,
): Trophy | null {
  if (!pick || !results) return null
  if (results.winner && results.winner === pick.candidateId) return 'gold'
  if (results.firstRunnerUp && results.firstRunnerUp === pick.candidateId) return 'silver'
  if (results.secondRunnerUp && results.secondRunnerUp === pick.candidateId) return 'bronze'
  return null
}

export function isEliminated(status: CandidateStatus): boolean {
  return status === 'eliminated'
}

/** Durée approximative de l'émission (pour « En direct »). */
export const SHOW_DURATION_MS = 4 * 60 * 60 * 1000
/** Le badge « En direct » apparaît une heure avant le début de l'émission. */
export const LIVE_LEAD_MS = 60 * 60 * 1000

/**
 * true si l'émission est en cours ou commence dans l'heure (badge « En direct »).
 * Faux avant (répétition, pronos fermés en avance) et après la fin de l'émission.
 */
export function isShowLive(showAt: Date | null | undefined, now: Date): boolean {
  if (!showAt) return false
  const t = now.getTime() - showAt.getTime()
  return t >= -LIVE_LEAD_MS && t < SHOW_DURATION_MS
}
