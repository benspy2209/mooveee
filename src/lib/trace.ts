// Lot C6 (retour du 30/12) : itinéraire par les rues entre points PUBLICS
// (fonction Edge « trace », moteur OSRM sur OpenStreetMap). Si le moteur
// est indisponible : ligne droite, durée estimée, marquée « environ ».
// Sans trafic en temps réel, tout est une estimation : toujours afficher
// « environ » (C6.4).
import { distanceKm } from './zone.ts'
import type { Point } from './zone.ts'

export interface Trace {
  /** Points [lng, lat] du trait (ordre GeoJSON, prêt pour <Carte>). */
  coords: Array<[number, number]>
  minutes: number
  km: number
  /** 'rues' = calculé par les rues ; 'ligne' = repli à vol d'oiseau. */
  source: 'rues' | 'ligne'
  /** Durée et distance de chaque tronçon (n points → n - 1 tronçons). */
  etapes: Array<{ minutes: number; km: number }>
}

export interface Detour {
  minutes: number
  km: number
}

/** Estimation à vol d'oiseau : distance × 1,3 à 40 km/h (comme itineraire). */
export function traceLigneDroite(points: Point[]): Trace {
  const etapes = points.slice(1).map((p, i) => {
    const km = distanceKm(points[i], p) * 1.3
    return {
      km: Math.round(km * 10) / 10,
      minutes: Math.round((km / 40) * 60),
    }
  })
  return {
    coords: points.map((p) => [p.lng, p.lat]),
    minutes: etapes.reduce((s, e) => s + e.minutes, 0),
    km: Math.round(etapes.reduce((s, e) => s + e.km, 0) * 10) / 10,
    source: 'ligne',
    etapes,
  }
}

/**
 * Détour du conducteur (C6.2) : différence entre son trajet avec le passage
 * par le rendez-vous et son trajet habituel. Jamais négatif.
 */
export function detour(
  trajetHabituel: Pick<Trace, 'minutes' | 'km'>,
  trajetAvecRendezVous: Pick<Trace, 'minutes' | 'km'>,
): Detour {
  return {
    minutes: Math.max(
      0,
      Math.round(trajetAvecRendezVous.minutes - trajetHabituel.minutes),
    ),
    km: Math.max(
      0,
      Math.round((trajetAvecRendezVous.km - trajetHabituel.km) * 10) / 10,
    ),
  }
}

/** Texte prêt à afficher : « environ +3 min · +0,8 km ». */
export function texteDetour(d: Detour): string {
  return `environ +${d.minutes} min · +${d.km.toLocaleString('fr-BE')} km`
}

interface ReponseTrace {
  source: 'osrm' | 'indisponible' | 'trop_loin'
  minutes?: number
  km?: number
  coordinates?: Array<[number, number]>
  etapes?: Array<{ minutes: number; km: number }>
}

const cache = new Map<string, Trace>()

/**
 * Trajet par les rues entre 2 à 4 points PUBLICS (jamais un domicile).
 * Ne lève jamais d'erreur : repli en ligne droite.
 */
export async function tracer(points: Point[]): Promise<Trace> {
  if (points.length < 2) return traceLigneDroite(points)
  const cle = points
    .map((p) => `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`)
    .join(';')
  const connu = cache.get(cle)
  if (connu) return connu
  try {
    const { supabase } = await import('@/lib/supabase')
    const { data, error } = await supabase.functions.invoke<ReponseTrace>(
      'trace',
      {
        body: { points: points.slice(0, 4) },
      },
    )
    if (error || data?.source !== 'osrm' || !data.coordinates) {
      return traceLigneDroite(points)
    }
    const t: Trace = {
      coords: data.coordinates,
      minutes: data.minutes ?? 0,
      km: data.km ?? 0,
      source: 'rues',
      etapes: data.etapes ?? [],
    }
    cache.set(cle, t)
    return t
  } catch {
    return traceLigneDroite(points)
  }
}

/**
 * Détour d'un conducteur : départ → arrivée habituel, contre départ →
 * rendez-vous → arrivée. Le départ est son point habituel public (ou sa
 * position du moment, utilisée pour le calcul puis oubliée).
 */
export async function calculerDetour(
  depart: Point,
  rendezVous: Point,
  arrivee: Point,
): Promise<{ detour: Detour; habituel: Trace; avecRendezVous: Trace }> {
  const [habituel, avecRendezVous] = await Promise.all([
    tracer([depart, arrivee]),
    tracer([depart, rendezVous, arrivee]),
  ])
  return { detour: detour(habituel, avecRendezVous), habituel, avecRendezVous }
}
