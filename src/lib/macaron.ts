// Lot D (retour du 30/12) : le macaron. Le pourcentage mesure le TRAJET,
// jamais la personne (D4) : aucune donnée de confiance n'entre ici.
// Pondération de départ (D3) : horaire 40 · détour 40 · places et retour 20.
// Couleur : vert > 75, orange 50 à 75, gris < 50 (« hors de votre chemin »).

export interface MacaronEntree {
  /** Écart en minutes entre le passage du conducteur et le rendez-vous. null = inconnu. */
  ecartHoraireMin: number | null
  /** Minutes de détour pour le conducteur. null = inconnu. */
  detourMin: number | null
  /** Le conducteur a assez de places pour les enfants demandés. */
  placesOk: boolean
  /** Un retour est demandé aussi. */
  retourDemande: boolean
  /** Le conducteur (ou la réponse) couvre aussi le retour. */
  retourCouvert: boolean
}

export type CouleurMacaron = 'vert' | 'orange' | 'gris'

export interface Macaron {
  pct: number
  couleur: CouleurMacaron
  horaire: number // sur 40
  detour: number // sur 40
  placesRetour: number // sur 20
}

export const SEUIL_HORS_CHEMIN = 50

function borne(x: number, min: number, max: number) {
  return Math.min(max, Math.max(min, x))
}

/** 40 points à 0 min d'écart, 0 point à 30 min ou plus (limite d'attente). */
export function pointsHoraire(ecartMin: number | null): number {
  if (ecartMin == null) return 20
  return Math.round(40 * (1 - borne(Math.abs(ecartMin), 0, 30) / 30))
}

/** 40 points sans détour, 0 point à 15 min de détour ou plus. */
export function pointsDetour(detourMin: number | null): number {
  if (detourMin == null) return 20
  return Math.round(40 * (1 - borne(detourMin, 0, 15) / 15))
}

export function pointsPlacesRetour(e: MacaronEntree): number {
  if (!e.placesOk) return 0
  if (!e.retourDemande) return 20
  return e.retourCouvert ? 20 : 10
}

export function couleurMacaron(pct: number): CouleurMacaron {
  if (pct > 75) return 'vert'
  if (pct >= SEUIL_HORS_CHEMIN) return 'orange'
  return 'gris'
}

export function calculerMacaron(e: MacaronEntree): Macaron {
  const horaire = pointsHoraire(e.ecartHoraireMin)
  const detour = pointsDetour(e.detourMin)
  const placesRetour = pointsPlacesRetour(e)
  const pct = borne(horaire + detour + placesRetour, 0, 100)
  return { pct, couleur: couleurMacaron(pct), horaire, detour, placesRetour }
}

export const PHRASE_MACARON =
  'Le pourcentage mesure le trajet, pas la personne. Mooveee ne garantit pas les personnes.'
