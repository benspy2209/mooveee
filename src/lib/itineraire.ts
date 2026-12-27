// Lot 14 (étape 2) : durée en voiture entre deux points, par la fonction
// Edge « itineraire » (Google derrière un filtre à vol d'oiseau, aucune
// donnée nominative). Si la fonction est indisponible, estimation locale.
import { supabase } from '@/lib/supabase'
import { arrondirCoord, distanceKm, vautUnAppelGoogle } from '@/lib/zone'
import type { Point } from '@/lib/zone'

export interface Duree {
  km: number
  minutes: number | null
  source: 'google' | 'estimation' | 'trop_loin'
}

export function estimationLocale(a: Point, b: Point): Duree {
  const km = Math.round(distanceKm(a, b) * 10) / 10
  if (!vautUnAppelGoogle(a, b))
    return { km, minutes: null, source: 'trop_loin' }
  return {
    km,
    minutes: Math.round(((km * 1.3) / 40) * 60),
    source: 'estimation',
  }
}

export async function dureeTrajet(a: Point, b: Point): Promise<Duree> {
  if (!vautUnAppelGoogle(a, b)) return estimationLocale(a, b)
  const { data, error } = await supabase.functions.invoke<Duree>('itineraire', {
    body: { from: arrondirCoord(a), to: arrondirCoord(b) },
  })
  if (error || !data) return estimationLocale(a, b)
  return data
}
