import { supabase } from '@/lib/supabase'
import { apresFinDeSerie, cleOccurrence, dansUnePause } from '@/lib/calendrier'

import type { Database } from '@/types/database'
import { messageErreur } from '@/lib/erreurs'

type TripDirection = Database['public']['Enums']['trip_direction']
type DistanceBand = Database['public']['Enums']['distance_band']

// ---------------------------------------------------------------------
// Génération des trajets depuis les activités — partagée entre l'écran
// Semaine (bouton « Générer les trajets ») et le formulaire d'activité
// (génération automatique à l'enregistrement). Une seule implémentation
// pour une logique sensible aux changements d'heure : jamais deux
// copies qui divergent.
//
// Fuseau : les heures sont stockées en UTC mais saisies en heure locale
// belge. Toute l'arithmétique d'occurrences se fait en calendrier
// Europe/Brussels, jamais par addition de sept jours sur un timestamp
// UTC : un tennis à 16h reste à 16h après le changement d'heure.
// ---------------------------------------------------------------------

export const BRUSSELS_TZ = 'Europe/Brussels'

export const HOME_LABEL = 'Domicile'

export const HORIZONS = [
  { days: 28, label: '4 semaines' },
  { days: 91, label: '3 mois' },
  { days: 182, label: '6 mois' },
  { days: 365, label: '1 an' },
]
export const DEFAULT_HORIZON_DAYS = 91 // 3 mois

// Taille des lots d'insertion : sur un an, une activité récurrente
// représente une centaine de trajets — jamais une requête par trajet.
export const INSERT_BATCH_SIZE = 200

export interface WallClock {
  y: number
  m: number // 1-12
  d: number
  hh: number
  mm: number
}

const brusselsParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: BRUSSELS_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

export function toBrusselsWallClock(date: Date): WallClock {
  const parts: Record<string, number> = {}
  for (const part of brusselsParts.formatToParts(date)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value)
  }
  return {
    y: parts.year,
    m: parts.month,
    d: parts.day,
    hh: parts.hour === 24 ? 0 : parts.hour,
    mm: parts.minute,
  }
}

// Timestamp UTC dont l'affichage en Europe/Brussels correspond au
// mur d'horloge demandé. Ajustement itératif (gère les deux
// changements d'heure sans librairie).
export function fromBrusselsWallClock(w: WallClock): Date {
  let ts = Date.UTC(w.y, w.m - 1, w.d, w.hh, w.mm)
  for (let i = 0; i < 2; i++) {
    const shown = toBrusselsWallClock(new Date(ts))
    ts +=
      Date.UTC(w.y, w.m - 1, w.d, w.hh, w.mm) -
      Date.UTC(shown.y, shown.m - 1, shown.d, shown.hh, shown.mm)
  }
  return new Date(ts)
}

// Arithmétique de dates pures (année/mois/jour), sans heure : sûre
// vis-à-vis des changements d'heure.
export function addDays(w: WallClock, days: number): WallClock {
  const d = new Date(Date.UTC(w.y, w.m - 1, w.d + days))
  return {
    y: d.getUTCFullYear(),
    m: d.getUTCMonth() + 1,
    d: d.getUTCDate(),
    hh: w.hh,
    mm: w.mm,
  }
}

// Jour de semaine calendaire (0 = dimanche … 6 = samedi).
export function weekdayOf(w: WallClock): number {
  return new Date(Date.UTC(w.y, w.m - 1, w.d)).getUTCDay()
}

export function sameCalendarDay(a: WallClock, b: WallClock): boolean {
  return a.y === b.y && a.m === b.m && a.d === b.d
}

const RRULE_JS_DAYS: Record<string, number> = {
  SU: 0,
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
}

export function parseRruleDays(rrule: string): Array<number> {
  const byday = rrule.split(';').find((part) => part.startsWith('BYDAY='))
  if (!byday) return []
  return byday
    .slice('BYDAY='.length)
    .split(',')
    .map((code) => RRULE_JS_DAYS[code])
    .filter((d) => d !== undefined)
}

interface ActivityForGeneration {
  id: string
  child_id: string
  label: string
  location_label: string | null
  place_id: string | null
  distance_band: DistanceBand
  rrule: string | null
  starts_at: string | null
  ends_at: string | null
  arrival_margin_min: number | null
  departure_delay_min: number | null
  travel_minutes: number | null
  series_ends_on: string | null
}

// Marges horaires (0026). Le trajet n'est pas à l'heure de l'activité :
// à l'aller l'enfant doit être ARRIVÉ avant le début, au retour il faut
// le temps de sortir. Sans cela, un tennis de 17 h à 18 h produisait un
// départ à 17 h (défaut relevé par le porteur le 22/10/2026).
//
// La durée de trajet est SAISIE par le parent, jamais calculée : aucun
// service d'itinéraires n'est appelé, donc aucune donnée de
// localisation ne quitte l'application.
export interface MargesHoraires {
  arrival_margin_min: number
  departure_delay_min: number
  travel_minutes: number
}

export const MARGES_PAR_DEFAUT: MargesHoraires = {
  arrival_margin_min: 10,
  departure_delay_min: 10,
  travel_minutes: 15,
}

/** Heure de départ de l'aller : arriver avant le début de l'activité. */
export function departAller(debutActivite: Date, marges: MargesHoraires): Date {
  return new Date(
    debutActivite.getTime() -
      (marges.arrival_margin_min + marges.travel_minutes) * 60_000,
  )
}

/** Heure de départ du retour : laisser le temps de sortir. */
export function departRetour(finActivite: Date, marges: MargesHoraires): Date {
  return new Date(finActivite.getTime() + marges.departure_delay_min * 60_000)
}

/** Marges d'une activité, complétées par les valeurs par défaut. */
export function margesDe(
  activity: {
    arrival_margin_min: number | null
    departure_delay_min: number | null
    travel_minutes: number | null
  },
  defauts: MargesHoraires = MARGES_PAR_DEFAUT,
): MargesHoraires {
  return {
    arrival_margin_min:
      activity.arrival_margin_min ?? defauts.arrival_margin_min,
    departure_delay_min:
      activity.departure_delay_min ?? defauts.departure_delay_min,
    travel_minutes: activity.travel_minutes ?? defauts.travel_minutes,
  }
}

// Génère les trajets manquants du foyer sur l'horizon donné, rattache
// les enfants et propage les tranches de distance. Idempotente de bout
// en bout : ON CONFLICT DO NOTHING sur l'index unique
// (activity_id, direction, scheduled_at) — conducteurs attribués et
// occurrences annulées ne sont jamais écrasés, une régénération
// n'ajoute que le manquant.
export async function generateTripsForHousehold(
  householdId: string,
  horizonDays: number,
  onProgress?: (done: number, total: number) => void,
): Promise<{
  insertedCount: number
  retires: number
  deplaces: number
  propositions: number
  aTraiter: number
}> {
  const now = new Date()
  const todayBxl = toBrusselsWallClock(now)
  // Les trajets déjà créés plus loin (génération sur un an) doivent
  // aussi suivre l'activité : l'horizon s'étend jusqu'au dernier trajet
  // futur existant du foyer (0042).
  const { data: lastTrip, error: lastError } = await supabase
    .from('trips')
    .select('scheduled_at')
    .eq('household_id', householdId)
    .not('activity_id', 'is', null)
    .order('scheduled_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (lastError) {
    throw new Error(messageErreur(lastError))
  }
  const requested = fromBrusselsWallClock(
    addDays({ ...todayBxl, hh: 0, mm: 0 }, horizonDays),
  )
  const lastAt = lastTrip ? new Date(lastTrip.scheduled_at) : null
  if (lastAt && lastAt >= requested) {
    horizonDays = Math.ceil((lastAt.getTime() - now.getTime()) / 86_400_000) + 1
  }
  const horizon = fromBrusselsWallClock(
    addDays({ ...todayBxl, hh: 0, mm: 0 }, horizonDays),
  )

  const [activitiesResult, existingResult, pausesResult] = await Promise.all([
    supabase
      .from('activities')
      .select(
        'id, child_id, label, location_label, place_id, distance_band, rrule, starts_at, ends_at, arrival_margin_min, departure_delay_min, travel_minutes, series_ends_on',
      )
      .eq('household_id', householdId),
    supabase
      .from('trips')
      .select('activity_id, direction, scheduled_at, moved_from')
      .eq('household_id', householdId)
      .not('activity_id', 'is', null)
      .or(
        `and(scheduled_at.gte.${now.toISOString()},scheduled_at.lt.${horizon.toISOString()}),moved_from.not.is.null`,
      ),
    // « Suspendre mes trajets du … au … » (0046) : aucune occurrence ces
    // jours-là ; la réconciliation retire celles qui existent déjà.
    supabase
      .from('household_trip_pauses')
      .select('starts_on, ends_on')
      .eq('household_id', householdId),
  ])

  const loadError =
    activitiesResult.error ?? existingResult.error ?? pausesResult.error
  if (
    loadError ||
    !activitiesResult.data ||
    !existingResult.data ||
    !pausesResult.data
  ) {
    throw new Error(messageErreur(loadError))
  }
  const activities: Array<ActivityForGeneration> = activitiesResult.data
  const pauses = pausesResult.data

  // Un trajet déplacé (0036) occupe aussi son créneau d'origine : la
  // génération ne doit pas le recréer.
  const existingKeys = new Set(
    existingResult.data.flatMap((t) =>
      [t.scheduled_at, t.moved_from]
        .filter((iso): iso is string => iso !== null)
        .map((iso) => cleOccurrence(t.activity_id ?? '', t.direction, iso)),
    ),
  )

  interface NewTrip {
    household_id: string
    activity_id: string
    direction: TripDirection
    scheduled_at: string
    origin_label: string
    destination_label: string
    origin_place_id: string | null
    destination_place_id: string | null
    distance_band: DistanceBand
  }

  const newTrips: Array<NewTrip> = []
  // Toutes les occurrences attendues, existantes ou non : la base retire
  // ensuite les trajets futurs qui n'y figurent plus (0042).
  const expected: Array<{
    activity_id: string
    direction: TripDirection
    scheduled_at: string
  }> = []

  function pushOccurrence(
    activity: ActivityForGeneration,
    startsAt: Date,
    endsAt: Date,
  ) {
    const place = activity.location_label ?? activity.label
    const occurrences: Array<{
      direction: TripDirection
      at: Date
      origin: string
      destination: string
    }> = [
      {
        direction: 'aller',
        at: departAller(startsAt, margesDe(activity)),
        origin: HOME_LABEL,
        destination: place,
      },
      {
        direction: 'retour',
        at: departRetour(endsAt, margesDe(activity)),
        origin: place,
        destination: HOME_LABEL,
      },
    ]
    for (const occ of occurrences) {
      const iso = occ.at.toISOString()
      const key = cleOccurrence(activity.id, occ.direction, iso)
      expected.push({
        activity_id: activity.id,
        direction: occ.direction,
        scheduled_at: iso,
      })
      if (existingKeys.has(key)) continue
      existingKeys.add(key)
      newTrips.push({
        household_id: householdId,
        activity_id: activity.id,
        direction: occ.direction,
        scheduled_at: iso,
        origin_label: occ.origin,
        destination_label: occ.destination,
        // Lieu public normalisé de l'activité (0019). Le domicile n'a
        // jamais de place_id : il reste le label « Domicile ».
        origin_place_id: occ.direction === 'retour' ? activity.place_id : null,
        destination_place_id:
          occ.direction === 'aller' ? activity.place_id : null,
        distance_band: activity.distance_band,
      })
    }
  }

  for (const activity of activities) {
    if (!activity.starts_at) continue
    const endIso = activity.ends_at ?? activity.starts_at

    if (!activity.rrule) {
      const startsAt = new Date(activity.starts_at)
      if (
        startsAt > now &&
        startsAt < horizon &&
        !dansUnePause(toBrusselsWallClock(startsAt), pauses)
      ) {
        pushOccurrence(activity, startsAt, new Date(endIso))
      }
      continue
    }

    // Hebdomadaire : heures murales bruxelloises de l'activité,
    // réappliquées à chaque date calendaire du créneau. Jamais de
    // « + 7 jours » sur un timestamp UTC.
    const days = parseRruleDays(activity.rrule)
    if (days.length === 0) continue
    const startWall = toBrusselsWallClock(new Date(activity.starts_at))
    const endWall = toBrusselsWallClock(new Date(endIso))

    for (let i = 0; i < horizonDays; i++) {
      const day = addDays({ ...todayBxl, hh: 0, mm: 0 }, i)
      if (!days.includes(weekdayOf(day))) continue
      if (apresFinDeSerie(day, activity.series_ends_on)) continue
      if (dansUnePause(day, pauses)) continue
      const startsAt = fromBrusselsWallClock({
        ...day,
        hh: startWall.hh,
        mm: startWall.mm,
      })
      if (startsAt <= now || startsAt >= horizon) continue
      const endsAt = fromBrusselsWallClock({
        ...day,
        hh: endWall.hh,
        mm: endWall.mm,
      })
      pushOccurrence(activity, startsAt, endsAt)
    }
  }

  // Insertion par lots. upsert + ignoreDuplicates = ON CONFLICT DO
  // NOTHING sur l'index unique : seuls les trajets réellement créés
  // sont renvoyés, les existants ne sont pas touchés.
  let insertedCount = 0
  if (newTrips.length > 0) {
    onProgress?.(0, newTrips.length)
    for (let i = 0; i < newTrips.length; i += INSERT_BATCH_SIZE) {
      const batch = newTrips.slice(i, i + INSERT_BATCH_SIZE)
      const { data: batchInserted, error: insertError } = await supabase
        .from('trips')
        .upsert(batch, {
          onConflict: 'activity_id,direction,scheduled_at',
          ignoreDuplicates: true,
        })
        .select('id')

      if (insertError || !batchInserted) {
        throw new Error(messageErreur(insertError))
      }

      insertedCount += batchInserted.length
      onProgress?.(
        Math.min(i + INSERT_BATCH_SIZE, newTrips.length),
        newTrips.length,
      )
    }
  }

  // Une activité modifiée ne laisse pas son ancienne série (0042) :
  // trajets futurs hors des occurrences attendues retirés, ou déplacés
  // avec une proposition de changement si une autre famille est concernée.
  const { data: reconcile, error: reconcileError } = await supabase.rpc(
    'reconcile_activity_trips',
    {
      p_household: householdId,
      p_expected: expected,
      p_from: now.toISOString(),
      p_until: horizon.toISOString(),
    },
  )
  if (reconcileError) {
    throw new Error(messageErreur(reconcileError))
  }
  const bilan = reconcile.at(0) ?? {
    retires: 0,
    deplaces: 0,
    propositions: 0,
    a_traiter: 0,
  }

  // Rattachement des enfants — rattrapage intégré : chaque génération
  // (re)pose le lien enfant/activité sur TOUS les trajets générés du
  // foyer, nouveaux comme anciens. Idempotent via la clé primaire
  // (trip_id, child_id) : ON CONFLICT DO NOTHING, jamais de doublon.
  const childByActivity = new Map(activities.map((a) => [a.id, a.child_id]))
  const links: Array<{ trip_id: string; child_id: string }> = []
  const PAGE_SIZE = 1000
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data: page, error: pageError } = await supabase
      .from('trips')
      .select('id, activity_id')
      .eq('household_id', householdId)
      .not('activity_id', 'is', null)
      .order('id')
      .range(from, from + PAGE_SIZE - 1)

    if (pageError || !page) {
      throw new Error(messageErreur(pageError))
    }
    for (const t of page) {
      const childId = t.activity_id
        ? childByActivity.get(t.activity_id)
        : undefined
      if (childId) links.push({ trip_id: t.id, child_id: childId })
    }
    if (page.length < PAGE_SIZE) break
  }

  for (let i = 0; i < links.length; i += INSERT_BATCH_SIZE) {
    const { error: linkError } = await supabase
      .from('trip_children')
      .upsert(links.slice(i, i + INSERT_BATCH_SIZE), {
        onConflict: 'trip_id,child_id',
        ignoreDuplicates: true,
      })

    if (linkError) {
      throw new Error(messageErreur(linkError))
    }
  }

  // Propagation de la tranche de distance — rattrapage intégré, comme
  // pour les enfants (0015) : chaque génération réaligne la tranche de
  // TOUS les trajets générés du foyer sur celle de leur activité.
  // Conducteurs et annulations non touchés.
  const bandGroups = new Map<DistanceBand, Array<string>>()
  for (const a of activities) {
    const group = bandGroups.get(a.distance_band) ?? []
    group.push(a.id)
    bandGroups.set(a.distance_band, group)
  }
  for (const [band, activityIds] of bandGroups) {
    const { error: bandError } = await supabase
      .from('trips')
      .update({ distance_band: band })
      .eq('household_id', householdId)
      .in('activity_id', activityIds)

    if (bandError) {
      throw new Error(messageErreur(bandError))
    }
  }

  // Propagation du lieu normalisé (0019) — même logique de rattrapage :
  // chaque génération réaligne le place_id des trajets générés sur celui
  // de leur activité (destination à l'aller, origine au retour).
  for (const a of activities) {
    if (!a.place_id) continue
    const [allerResult, retourResult] = await Promise.all([
      supabase
        .from('trips')
        .update({ destination_place_id: a.place_id })
        .eq('activity_id', a.id)
        .eq('direction', 'aller')
        .is('destination_place_id', null),
      supabase
        .from('trips')
        .update({ origin_place_id: a.place_id })
        .eq('activity_id', a.id)
        .eq('direction', 'retour')
        .is('origin_place_id', null),
    ])
    const placeError = allerResult.error ?? retourResult.error
    if (placeError) {
      throw new Error(messageErreur(placeError))
    }
  }

  // Appariement aller<->retour (0019, Doc v4 §4.1) : lien d'AFFICHAGE
  // entre les deux sens d'une même occurrence (même activité, même jour
  // Europe/Brussels). Aucune dépendance fonctionnelle. Idempotent : ne
  // touche que les trajets encore non liés.
  const { data: unlinked, error: unlinkedError } = await supabase
    .from('trips')
    .select('id, activity_id, direction, scheduled_at, linked_trip_id')
    .eq('household_id', householdId)
    .not('activity_id', 'is', null)
    .is('linked_trip_id', null)

  if (unlinkedError) {
    throw new Error(messageErreur(unlinkedError))
  }

  const byOccurrence = new Map<string, { aller?: string; retour?: string }>()
  for (const t of unlinked ?? []) {
    const wall = toBrusselsWallClock(new Date(t.scheduled_at))
    const key = `${t.activity_id}|${wall.y}-${wall.m}-${wall.d}`
    const pair = byOccurrence.get(key) ?? {}
    pair[t.direction as TripDirection] = t.id
    byOccurrence.set(key, pair)
  }

  const linkUpdates: Array<{ id: string; linked: string }> = []
  for (const pair of byOccurrence.values()) {
    if (pair.aller && pair.retour) {
      linkUpdates.push({ id: pair.aller, linked: pair.retour })
      linkUpdates.push({ id: pair.retour, linked: pair.aller })
    }
  }
  for (let i = 0; i < linkUpdates.length; i += 10) {
    const chunk = linkUpdates.slice(i, i + 10)
    const results = await Promise.all(
      chunk.map((u) =>
        supabase
          .from('trips')
          .update({ linked_trip_id: u.linked })
          .eq('id', u.id),
      ),
    )
    const linkError = results.find((r) => r.error)?.error
    if (linkError) {
      throw new Error(messageErreur(linkError))
    }
  }

  return {
    insertedCount,
    retires: bilan.retires,
    deplaces: bilan.deplaces,
    propositions: bilan.propositions,
    aTraiter: bilan.a_traiter,
  }
}
