// Lot 15 (étape 2) : cercle de chemin, version simple. Un trajet publié
// d'une autre famille est une piste s'il passe près : écart horaire dans
// la limite de l'activité (30 min par défaut), détour dans la limite du
// conducteur (10 min par défaut), temps en plus acceptable pour l'enfant
// (15 min par défaut). La piste mène à la demande de place habituelle :
// rien n'est réservé ni assigné (interdit 4).
import { distanceKm } from './zone.ts'
import type { Point } from './zone.ts'

export interface Reglages {
  ecartMaxMin: number
  detourMaxMin: number
  tempsEnPlusMaxMin: number
}

export const REGLAGES_DEFAUT: Reglages = {
  ecartMaxMin: 30,
  detourMaxMin: 10,
  tempsEnPlusMaxMin: 15,
}

export interface Besoin {
  depart: Point | null
  arrivee: Point | null
  heure: string
}

export interface Offre {
  depart: Point | null
  arrivee: Point | null
  heure: string
}

export interface Piste {
  ok: boolean
  detourMin: number | null
  ecartMin: number
  tempsEnPlusMin: number | null
  phrase: string
}

/** Durée estimée en voiture (distance × 1,3 à 40 km/h). */
export function minutesEstimees(a: Point, b: Point): number {
  return ((distanceKm(a, b) * 1.3) / 40) * 60
}

export function evaluerPiste(
  besoin: Besoin,
  offre: Offre,
  reglages: Reglages = REGLAGES_DEFAUT,
  duree: (a: Point, b: Point) => number = minutesEstimees,
): Piste {
  const ecartMin = Math.round(
    Math.abs(
      new Date(offre.heure).getTime() - new Date(besoin.heure).getTime(),
    ) / 60000,
  )
  const ko = (
    phrase: string,
    detour: number | null = null,
    enPlus: number | null = null,
  ): Piste => ({
    ok: false,
    detourMin: detour,
    ecartMin,
    tempsEnPlusMin: enPlus,
    phrase,
  })
  if (ecartMin > reglages.ecartMaxMin) return ko('Horaire trop éloigné')
  if (!besoin.arrivee || !offre.arrivee) return ko('Lieux à préciser')

  const P = besoin.depart
  const M = besoin.arrivee
  const A = offre.depart
  const B = offre.arrivee

  let detour: number
  let enPlus: number
  if (A && P) {
    // Le conducteur passe prendre l'enfant, le dépose, puis finit sa route.
    const direct = duree(A, B)
    detour = duree(A, P) + duree(P, M) + duree(M, B) - direct
    enPlus = 0
  } else {
    // Départ du conducteur inconnu (domicile) : on ne juge que la fin du
    // trajet, déposer l'enfant puis rejoindre sa destination.
    detour = 2 * duree(M, B)
    enPlus = duree(M, B)
    if (P && duree(P, B) > reglages.detourMaxMin + 5 && duree(P, M) > 5) {
      return ko('Point de départ trop loin du trajet')
    }
  }
  detour = Math.max(0, Math.round(detour))
  enPlus = Math.max(0, Math.round(enPlus))
  if (detour > reglages.detourMaxMin)
    return ko('Détour trop long', detour, enPlus)
  if (enPlus > reglages.tempsEnPlusMaxMin)
    return ko('Trop long pour l’enfant', detour, enPlus)
  return {
    ok: true,
    detourMin: detour,
    ecartMin,
    tempsEnPlusMin: enPlus,
    phrase: phraseSimple(detour, ecartMin),
  }
}

export function phraseSimple(detourMin: number, ecartMin: number): string {
  const d = detourMin === 0 ? 'Sans détour' : `+${detourMin} min de détour`
  const e =
    ecartMin === 0 ? 'à votre heure' : `à ${ecartMin} min de votre heure`
  return `${d} · ${e}`
}

export function trierPistes<T extends { piste: Piste }>(
  liste: Array<T>,
): Array<T> {
  return liste
    .filter((x) => x.piste.ok)
    .sort(
      (a, b) =>
        (a.piste.detourMin ?? 99) +
        a.piste.ecartMin / 3 -
        ((b.piste.detourMin ?? 99) + b.piste.ecartMin / 3),
    )
}
