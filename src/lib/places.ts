// Lieux intelligents (Doc v4 §7) — autocomplete Photon (OSM, serveurs UE,
// sans clé) + référentiel partagé `places` + favoris de foyer.
//
// Règle absolue : ne géocoder que des lieux PUBLICS (écoles, clubs,
// salles). Jamais un domicile — le domicile reste le label « Domicile »
// et la zone floue users.postal_code.
import { supabase } from '@/lib/supabase'
import { messageErreur } from '@/lib/erreurs'
import { bboxRecherche, trierParDistance } from '@/lib/zone'
import type { Point } from '@/lib/zone'

export interface PlaceSuggestion {
  externalId: string
  label: string
  detail: string | null
  postalCode: string | null
  municipality: string | null
  lat: number | null
  lng: number | null
}

export interface FavoritePlace {
  placeId: string
  label: string
  municipality: string | null
}

const PHOTON_URL = 'https://photon.komoot.io/api'

// Centre par défaut : centre approximatif de la Belgique.
export const CENTRE_BELGIQUE: Point = { lat: 50.7, lng: 4.5 }

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] }
  properties?: {
    osm_type?: string
    osm_id?: number
    name?: string
    street?: string
    housenumber?: string
    postcode?: string
    city?: string
    state?: string
  }
}

// Lot 14 : du plus proche au plus loin. La zone de recherche part des
// environs du centre (zone du parent, lieux du foyer, ou position du
// téléphone s'il l'accepte), puis s'élargit à la Belgique et aux pays
// voisins à mesure que la saisie s'allonge. Jamais le reste du monde.
export async function searchPlaces(
  query: string,
  signal?: AbortSignal,
  centre: Point = CENTRE_BELGIQUE,
): Promise<Array<PlaceSuggestion>> {
  const b = bboxRecherche(query, centre)
  const url =
    `${PHOTON_URL}?q=${encodeURIComponent(query)}` +
    `&lang=fr&limit=8&lat=${centre.lat.toFixed(2)}&lon=${centre.lng.toFixed(2)}` +
    `&bbox=${b.minLng.toFixed(3)},${b.minLat.toFixed(3)},${b.maxLng.toFixed(3)},${b.maxLat.toFixed(3)}`
  const response = await fetch(url, { signal })
  if (!response.ok) {
    throw new Error(`Recherche de lieu indisponible (${response.status})`)
  }
  const payload = (await response.json()) as { features?: Array<PhotonFeature> }

  const suggestions: Array<PlaceSuggestion> = []
  for (const feature of payload.features ?? []) {
    const props = feature.properties ?? {}
    if (!props.name || !props.osm_type || props.osm_id == null) continue
    const detailParts = [props.postcode, props.city ?? props.state].filter(
      Boolean,
    ) as Array<string>
    const [lng, lat] = feature.geometry?.coordinates ?? [null, null]
    suggestions.push({
      externalId: `${props.osm_type}:${props.osm_id}`,
      label: props.name,
      detail: detailParts.length > 0 ? detailParts.join(' ') : null,
      postalCode: props.postcode ?? null,
      municipality: props.city ?? props.state ?? null,
      lat: lat ?? null,
      lng: lng ?? null,
    })
  }
  return trierParDistance(suggestions, centre).slice(0, 6)
}

/** Centre de recherche : zone du parent, sinon lieux favoris du foyer. */
export async function centreDeRecherche(householdId: string): Promise<Point> {
  const { data: auth } = await supabase.auth.getUser()
  if (auth.user) {
    const { data: moi } = await supabase
      .from('users')
      .select('zone_lat, zone_lng')
      .eq('id', auth.user.id)
      .maybeSingle()
    if (moi?.zone_lat != null && moi.zone_lng != null) {
      return { lat: Number(moi.zone_lat), lng: Number(moi.zone_lng) }
    }
  }
  const { data } = await supabase
    .from('household_places')
    .select('places (lat, lng)')
    .eq('household_id', householdId)
  const points = (data ?? [])
    .map((r) => r.places)
    .filter(
      (p): p is { lat: number; lng: number } =>
        p != null && p.lat != null && p.lng != null,
    )
  if (points.length === 0) return CENTRE_BELGIQUE
  return {
    lat: points.reduce((s, p) => s + Number(p.lat), 0) / points.length,
    lng: points.reduce((s, p) => s + Number(p.lng), 0) / points.length,
  }
}

// Upsert par external_place_id : deux formulations du même lieu pointent
// vers la même ligne (§7.1). Tolère la course entre deux clients.
export async function ensurePlace(
  suggestion: PlaceSuggestion,
): Promise<string> {
  const existing = await supabase
    .from('places')
    .select('id')
    .eq('external_place_id', suggestion.externalId)
    .maybeSingle()
  if (existing.error) throw new Error(messageErreur(existing.error))
  if (existing.data) return existing.data.id

  const { data: auth } = await supabase.auth.getUser()
  const inserted = await supabase
    .from('places')
    .insert({
      label: suggestion.label,
      external_place_id: suggestion.externalId,
      lat: suggestion.lat,
      lng: suggestion.lng,
      postal_code: suggestion.postalCode,
      municipality: suggestion.municipality,
      created_by: auth.user?.id ?? null,
    })
    .select('id')
    .single()

  if (!inserted.error) return inserted.data.id

  // Conflit d'unicité : un autre client a créé le lieu entre-temps.
  const retry = await supabase
    .from('places')
    .select('id')
    .eq('external_place_id', suggestion.externalId)
    .maybeSingle()
  if (retry.data) return retry.data.id
  throw new Error(messageErreur(inserted.error))
}

export async function fetchFavoritePlaces(
  householdId: string,
): Promise<Array<FavoritePlace>> {
  const { data, error } = await supabase
    .from('household_places')
    .select('place_id, custom_label, places (label, municipality)')
    .eq('household_id', householdId)
    .order('created_at', { ascending: true })
  if (error) throw new Error(messageErreur(error))
  return (data ?? []).map((row) => ({
    placeId: row.place_id,
    label: row.custom_label ?? row.places?.label ?? 'Lieu',
    municipality: row.places?.municipality ?? null,
  }))
}

export async function addFavoritePlace(
  householdId: string,
  placeId: string,
): Promise<void> {
  const { error } = await supabase
    .from('household_places')
    .upsert(
      { household_id: householdId, place_id: placeId },
      { onConflict: 'household_id,place_id', ignoreDuplicates: true },
    )
  if (error) throw new Error(messageErreur(error))
}

export async function removeFavoritePlace(
  householdId: string,
  placeId: string,
): Promise<void> {
  const { error } = await supabase
    .from('household_places')
    .delete()
    .eq('household_id', householdId)
    .eq('place_id', placeId)
  if (error) throw new Error(messageErreur(error))
}
