// Lot E (retour du 30/12) : mes trajets réguliers, privés au foyer
// (regular_trips, 0075). Fonctions pures, sans Supabase : elles disent si
// une demande d'un cercle tombe sur un de mes trajets (même jour, heure à
// ±30 min, même zone ou même lieu). Rien n'est réservé ni assigné : la
// suggestion mène à « Je peux l'emmener », action humaine (interdit 4).
// Aucune donnée d'enfant ici : la demande ne porte que le nombre d'enfants.
import { calculerMacaron } from './macaron.ts'
import type { Macaron } from './macaron.ts'

export interface TrajetRegulier {
  id: string
  label: string
  /** 1 = lundi … 7 = dimanche */
  weekdays: Array<number>
  /** « HH:MM » ou « HH:MM:SS », heure murale bruxelloise */
  depart_time: string
  to_zone: string | null
  /** Libellé du lieu de l'annuaire visé, s'il y en a un */
  to_place_label: string | null
  seats: number
  /** Lundi (AAAA-MM-JJ) de la seule semaine concernée, ou null = chaque semaine */
  only_week_of: string | null
}

export interface DemandeCercle {
  need_id: string
  scheduled_at: string
  children_count: number
  place_label: string | null
  meeting_point_label: string | null
  departure_zone: string | null
}

export interface Croisement<TDemande extends DemandeCercle = DemandeCercle> {
  demande: TDemande
  trajet: TrajetRegulier
  ecartMin: number
  macaron: Macaron
}

export const ECART_MAX_MIN = 30

const TZ = 'Europe/Brussels'

export interface Mural {
  /** AAAA-MM-JJ */
  date: string
  /** 1 = lundi … 7 = dimanche */
  isoJour: number
  minutes: number
}

export function muralBruxelles(iso: string): Mural {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso))
  const v = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const jours = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  return {
    date: `${v('year')}-${v('month')}-${v('day')}`,
    isoJour: jours.indexOf(v('weekday')) + 1,
    minutes: Number(v('hour')) * 60 + Number(v('minute')),
  }
}

export function minutesDe(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + (m || 0)
}

/** Lundi (AAAA-MM-JJ) de la semaine d'une date AAAA-MM-JJ. */
export function lundiDe(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d))
  const iso = ((t.getUTCDay() + 6) % 7) + 1
  t.setUTCDate(t.getUTCDate() - (iso - 1))
  return t.toISOString().slice(0, 10)
}

export function normaliser(s: string | null | undefined): string {
  return (s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Le trajet vise-t-il le lieu ou la zone de la demande ? */
export function memeDestination(t: TrajetRegulier, d: DemandeCercle): boolean {
  const cibles = [d.place_label, d.meeting_point_label, d.departure_zone]
    .map(normaliser)
    .filter(Boolean)
  const lieu = normaliser(t.to_place_label)
  if (lieu && cibles.some((c) => c === lieu || c.includes(lieu))) return true
  const zone = normaliser(t.to_zone)
  if (zone && cibles.some((c) => c === zone || c.includes(zone))) return true
  return false
}

/** Le trajet régulier roule-t-il ce jour-là ? */
export function rouleLe(t: TrajetRegulier, m: Mural): boolean {
  if (!t.weekdays.includes(m.isoJour)) return false
  if (t.only_week_of && t.only_week_of !== lundiDe(m.date)) return false
  return true
}

/** Écart en minutes si la demande tombe sur le trajet, sinon null. */
export function croise(t: TrajetRegulier, d: DemandeCercle): number | null {
  const m = muralBruxelles(d.scheduled_at)
  if (!rouleLe(t, m)) return null
  const ecart = m.minutes - minutesDe(t.depart_time)
  if (Math.abs(ecart) > ECART_MAX_MIN) return null
  if (!memeDestination(t, d)) return null
  return ecart
}

/** Toutes les demandes qui tombent sur un de mes trajets, la meilleure d'abord. */
export function suggestionsSurMonChemin<TDemande extends DemandeCercle>(
  trajets: Array<TrajetRegulier>,
  demandes: Array<TDemande>,
): Array<Croisement<TDemande>> {
  const res: Array<Croisement<TDemande>> = []
  for (const d of demandes) {
    let meilleur: Croisement<TDemande> | null = null
    for (const t of trajets) {
      const ecart = croise(t, d)
      if (ecart === null) continue
      const macaron = calculerMacaron({
        ecartHoraireMin: ecart,
        detourMin: null,
        placesOk: t.seats >= Math.max(1, d.children_count),
        retourDemande: false,
        retourCouvert: false,
      })
      if (!meilleur || macaron.pct > meilleur.macaron.pct)
        meilleur = { demande: d, trajet: t, ecartMin: ecart, macaron }
    }
    if (meilleur) res.push(meilleur)
  }
  return res.sort((a, b) => b.macaron.pct - a.macaron.pct)
}

export const LIBELLES_JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']

export function resumeJours(weekdays: Array<number>): string {
  const tri = [...weekdays].sort((a, b) => a - b)
  if (tri.join() === '1,2,3,4,5') return 'Du lundi au vendredi'
  if (tri.length === 7) return 'Tous les jours'
  return tri.map((j) => LIBELLES_JOURS[j - 1]).join(', ')
}
