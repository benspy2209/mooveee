// Retour complet de Stéphane (30/12) : logique pure de l'écran « Je peux
// emmener un enfant » et des rappels de l'accueil. Sans navigateur ni
// Supabase, testée dans aide-chemin.test.ts.
// D1 : le macaron du conducteur, détour estimé à vol d'oiseau (x 1,3 à
//      40 km/h, comme itineraire.ts) : toujours écrit « environ ».
// E3 : fréquence des suggestions (1 par jour, 1 par semaine, jamais).
// G2 : « Personne pour l'instant » après quelques heures, ou la veille au
//      soir si rien n'a bougé.
// G4/G5 : message d'invitation selon le type de cercle, et au plus un
//      rappel d'invitation par semaine, jamais après « Ne plus proposer ».
import { distanceKm } from './zone.ts'
import { calculerMacaron } from './macaron.ts'
import type { Point } from './zone.ts'
import type { Macaron } from './macaron.ts'

const FACTEUR_ROUTE = 1.3
const VITESSE_KMH = 40

export function minutesRoute(km: number): number {
  return ((km * FACTEUR_ROUTE) / VITESSE_KMH) * 60
}

/**
 * Détour en minutes pour passer par le rendez-vous, entre le départ du
 * conducteur et sa destination. null si l'un des trois points manque :
 * le macaron compte alors la moitié des points, sans rien inventer.
 */
export function detourMinutes(
  depart: Point | null,
  rdv: Point | null,
  destination: Point | null,
): number | null {
  if (!depart || !rdv || !destination) return null
  const arrivee = destination
  const direct = distanceKm(depart, arrivee)
  const parRdv = distanceKm(depart, rdv) + distanceKm(rdv, arrivee)
  return Math.max(0, Math.round(minutesRoute(parRdv - direct)))
}

export function detourKm(
  depart: Point | null,
  rdv: Point | null,
  destination: Point | null,
): number | null {
  if (!depart || !rdv || !destination) return null
  const arrivee = destination
  const km =
    (distanceKm(depart, rdv) +
      distanceKm(rdv, arrivee) -
      distanceKm(depart, arrivee)) *
    FACTEUR_ROUTE
  return Math.max(0, Math.round(km * 10) / 10)
}

/** Heure de passage au rendez-vous : départ + temps jusqu'au rendez-vous. */
export function heurePassage(
  departIso: string,
  depart: Point | null,
  rdv: Point | null,
): Date | null {
  if (!depart || !rdv) return null
  const min = minutesRoute(distanceKm(depart, rdv))
  return new Date(new Date(departIso).getTime() + min * 60_000)
}

export interface EntreeDemande {
  scheduledAt: string // heure du rendez-vous de la demande
  rdv: Point | null
  childrenCount: number
  returnRequested: boolean
}

export interface EntreeConducteur {
  departIso: string | null // heure de départ du conducteur (null : inconnue)
  depart: Point | null
  destination: Point | null
  places: number | null // null : non dit, on suppose que ça rentre
  couvreRetour: boolean
}

export interface MacaronConducteur extends Macaron {
  detourMin: number | null
  detourKm: number | null
  passage: Date | null
}

export function macaronConducteur(
  d: EntreeDemande,
  c: EntreeConducteur,
  // Détour calculé par les rues (C6) : remplace l'estimation à vol
  // d'oiseau quand le moteur d'itinéraire a répondu.
  parLesRues?: { minutes: number; km: number } | null,
): MacaronConducteur {
  const detour = parLesRues
    ? Math.round(parLesRues.minutes)
    : detourMinutes(c.depart, d.rdv, c.destination)
  const km = parLesRues
    ? Math.round(parLesRues.km * 10) / 10
    : detourKm(c.depart, d.rdv, c.destination)
  const passage = c.departIso
    ? heurePassage(c.departIso, c.depart, d.rdv)
    : null
  const ecart =
    passage != null
      ? Math.round(
          (passage.getTime() - new Date(d.scheduledAt).getTime()) / 60_000,
        )
      : null
  const m = calculerMacaron({
    ecartHoraireMin: ecart,
    detourMin: detour,
    placesOk: c.places == null || c.places >= d.childrenCount,
    retourDemande: d.returnRequested,
    retourCouvert: c.couvreRetour,
  })
  return { ...m, detourMin: detour, detourKm: km, passage }
}

// --- E3 : fréquence des suggestions -------------------------------------
export type FrequenceSuggestion = 'jour' | 'semaine' | 'jamais'

export function suggestionPermise(
  frequence: FrequenceSuggestion,
  derniere: Date | null,
  maintenant: Date,
): boolean {
  if (frequence === 'jamais') return false
  if (!derniere) return true
  const ecart = maintenant.getTime() - derniere.getTime()
  const jour = 86_400_000
  return frequence === 'jour' ? ecart >= jour : ecart >= 7 * jour
}

// --- G2 : personne pour l'instant ---------------------------------------
export const DELAI_SANS_REPONSE_H = 3

export function personnePourLinstant(
  publieLe: Date,
  trajetLe: Date,
  maintenant: Date,
): boolean {
  if (trajetLe.getTime() <= maintenant.getTime()) return false
  const heures = (maintenant.getTime() - publieLe.getTime()) / 3_600_000
  if (heures >= DELAI_SANS_REPONSE_H) return true
  // La veille au soir (à partir de 18 h) : rien n'a bougé, on le dit.
  const veille = new Date(trajetLe)
  veille.setDate(veille.getDate() - 1)
  veille.setHours(18, 0, 0, 0)
  return maintenant.getTime() >= veille.getTime() && heures >= 0.5
}

// --- G5 : rappel d'invitation, au plus un par semaine ---------------------
export function rappelInvitationPermis(
  jamais: boolean,
  dernier: Date | null,
  maintenant: Date,
): boolean {
  if (jamais) return false
  if (!dernier) return true
  return maintenant.getTime() - dernier.getTime() >= 7 * 86_400_000
}

// --- G4 : message d'invitation selon le type de cercle -------------------
export type TypeCercle =
  'ecole' | 'club' | 'quartier' | 'conservatoire' | 'autre'

export function messageInvitation(
  type: TypeCercle,
  nomCercle: string,
  lien: string,
): string {
  const debut: Record<TypeCercle, string> = {
    ecole: `Bonjour ! Pour les trajets de l'école, on s'organise entre parents de « ${nomCercle} » sur Mooveee : on voit qui fait quel trajet et on s'entraide pour emmener les enfants.`,
    club: `Bonjour ! Pour aller au club et en revenir, les parents de « ${nomCercle} » s'organisent sur Mooveee : on voit qui fait quel trajet et on s'entraide.`,
    conservatoire: `Bonjour ! Pour les cours à « ${nomCercle} », des parents s'organisent sur Mooveee pour partager les trajets des enfants.`,
    quartier: `Bonjour ! Entre voisins de « ${nomCercle} », on s'organise sur Mooveee pour partager les trajets des enfants.`,
    autre: `Bonjour ! On s'organise sur Mooveee dans « ${nomCercle} » pour partager les trajets des enfants entre familles.`,
  }
  return `${debut[type]} Chaque famille est validée par le responsable du cercle. Pour nous rejoindre : ${lien}`
}

// --- B2/B3 : prochaine occurrence d'un trajet régulier -------------------
// weekdays : 1 = lundi … 7 = dimanche (ISO, comme Mes trajets réguliers).
// Calcul sur l'heure murale bruxelloise, jamais par addition d'heures UTC.
export interface Murale {
  y: number
  m: number
  d: number
  hh: number
  mm: number
}

export function prochaineOccurrence(
  weekdays: Array<number>,
  departTime: string, // « HH:MM » ou « HH:MM:SS »
  maintenant: Murale,
): Murale | null {
  if (weekdays.length === 0) return null
  const [hh, mm] = departTime.split(':').map(Number)
  for (let i = 0; i < 8; i++) {
    const jour = new Date(
      Date.UTC(maintenant.y, maintenant.m - 1, maintenant.d + i),
    )
    const iso = ((jour.getUTCDay() + 6) % 7) + 1
    if (!weekdays.includes(iso)) continue
    if (i === 0 && hh * 60 + mm <= maintenant.hh * 60 + maintenant.mm) continue
    return {
      y: jour.getUTCFullYear(),
      m: jour.getUTCMonth() + 1,
      d: jour.getUTCDate(),
      hh,
      mm,
    }
  }
  return null
}

// Jour de la semaine (1 = lundi … 7 = dimanche) et date, à Bruxelles.
export function jourIsoBruxelles(iso: string): number {
  const j = new Date(iso).toLocaleDateString('en-GB', {
    timeZone: 'Europe/Brussels',
    weekday: 'short',
  })
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(j) + 1
}

export function dateBruxelles(iso: string): {
  y: number
  m: number
  d: number
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Brussels',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(iso))
  const v = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  return { y: v('year'), m: v('month'), d: v('day') }
}

/**
 * Un trajet régulier croise-t-il une demande ? Même jour de la semaine ;
 * renvoie l'heure murale du départ ce jour-là (null sinon).
 */
export function departRegulierLeJour(
  weekdays: Array<number>,
  departTime: string,
  demandeIso: string,
): Murale | null {
  if (!weekdays.includes(jourIsoBruxelles(demandeIso))) return null
  const [hh, mm] = departTime.split(':').map(Number)
  return { ...dateBruxelles(demandeIso), hh, mm }
}
