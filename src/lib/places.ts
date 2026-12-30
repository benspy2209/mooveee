// Lieux intelligents (Doc v4 §7) — annuaire Mooveee (`places`) d'abord,
// puis Photon (OSM, serveurs UE, sans clé), + favoris de foyer.
// Dossier budget de Stéphane (27/12/2026) : les lieux enregistrés ne
// viennent pas de Google (conditions EEE : coordonnées 30 jours, pas de
// test « dans la zone »). La recherche Google (fonction Edge « lieux »)
// reste dans le code, coupée tant que VITE_LIEUX_GOOGLE ne vaut pas « on ».
//
// Règle absolue : ne géocoder que des lieux PUBLICS (écoles, clubs,
// salles). Jamais un domicile — le domicile reste le label « Domicile »
// et la zone floue users.postal_code.
import { supabase } from '@/lib/supabase'
import { messageErreur } from '@/lib/erreurs'
import { bboxRecherche, trierParDistance } from '@/lib/zone'
import {
  adresseDeMaison,
  analyserRecherche,
  classerParGenre,
  fusionnerSuggestions,
  sansAccents,
} from '@/lib/lieux-regles'
import type { GenreLieu, TypeLieuParent } from '@/lib/lieux-regles'
import type { Point } from '@/lib/zone'

export interface PlaceSuggestion {
  externalId: string
  label: string
  detail: string | null
  postalCode: string | null
  municipality: string | null
  lat: number | null
  lng: number | null
  address?: string | null
  source?: 'google' | 'osm'
  /** Tag OSM principal (« leisure:swimming_pool »), Photon seulement. */
  categorie?: string | null
}

/** Résultat d'une recherche : suggestions, ou saisie refusée (adresse). */
export interface RechercheLieux {
  suggestions: Array<PlaceSuggestion>
  adresse: boolean
}

// Jeton de session Google : une session va de la première frappe au choix
// du lieu. Les frappes d'une session terminée par un choix ne sont pas
// facturées, seule la fiche du lieu l'est.
let jetonSession: string | null = null
function jeton(): string {
  jetonSession ??= crypto.randomUUID()
  return jetonSession
}
function finDeSession() {
  jetonSession = null
}

export interface FavoritePlace {
  placeId: string
  label: string
  municipality: string | null
}

const PHOTON_URL = 'https://photon.komoot.io/api'
const PHOTON_REVERSE_URL = 'https://photon.komoot.io/reverse'

// Centre par défaut : centre approximatif de la Belgique.
export const CENTRE_BELGIQUE: Point = { lat: 50.7, lng: 4.5 }

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] }
  properties?: {
    osm_type?: string
    osm_id?: number
    osm_key?: string
    osm_value?: string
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
async function searchPhoton(
  query: string,
  signal?: AbortSignal,
  centre: Point = CENTRE_BELGIQUE,
): Promise<Array<PlaceSuggestion>> {
  const b = bboxRecherche(query, centre)
  const url =
    `${PHOTON_URL}?q=${encodeURIComponent(query)}` +
    `&lang=fr&limit=8&lat=${centre.lat.toFixed(2)}&lon=${centre.lng.toFixed(2)}` +
    `&bbox=${b.minLng.toFixed(3)},${b.minLat.toFixed(3)},${b.maxLng.toFixed(3)},${b.maxLat.toFixed(3)}`
  return trierParDistance(await lirePhoton(url, signal), centre).slice(0, 6)
}

async function lirePhoton(
  url: string,
  signal?: AbortSignal,
): Promise<Array<PlaceSuggestion>> {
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
      categorie:
        props.osm_key && props.osm_value
          ? `${props.osm_key}:${props.osm_value}`
          : null,
    })
  }
  return suggestions
}

// Topo de Stéphane, point 9 : « piscine waterloo ». Photon cherche dans les
// noms : « Nausicaa » (la piscine de Waterloo) ne contient ni « piscine »
// ni « Waterloo ». Le mot générique devient un filtre osm_tag, et :
// - le reste est cherché comme nom parmi les lieux de ce genre ;
// - si le reste est une commune, les lieux de ce genre autour d'elle ;
// - sans reste, les lieux de ce genre autour du centre de recherche.
async function searchPhotonParGenre(
  query: string,
  genre: GenreLieu,
  reste: string,
  signal: AbortSignal | undefined,
  centre: Point,
): Promise<Array<PlaceSuggestion>> {
  const tags = [...genre.tagsForts, ...genre.tagsLarges]
    .map((t) => `&osm_tag=${encodeURIComponent(t)}`)
    .join('')
  const b = bboxRecherche(query, centre)
  const zone =
    `&bbox=${b.minLng.toFixed(3)},${b.minLat.toFixed(3)},` +
    `${b.maxLng.toFixed(3)},${b.maxLat.toFixed(3)}`
  const pres = (p: Point) => `&lat=${p.lat.toFixed(4)}&lon=${p.lng.toFixed(4)}`
  const autour = (p: Point, km: number) =>
    lirePhoton(
      `${PHOTON_REVERSE_URL}?lang=fr&limit=15&radius=${km}${pres(p)}${tags}`,
      signal,
    ).then((l) => trierParDistance(l, p))

  if (reste.length < 2) {
    return classerParGenre(await autour(centre, 5), genre, '')
  }

  const parNom = lirePhoton(
    `${PHOTON_URL}?q=${encodeURIComponent(reste)}&lang=fr&limit=10` +
      `${pres(centre)}${zone}${tags}`,
    signal,
  ).then((l) => trierParDistance(l, centre))
  const dansLaCommune = lirePhoton(
    `${PHOTON_URL}?q=${encodeURIComponent(reste)}&lang=fr&limit=1` +
      `&layer=city&layer=locality&layer=district${pres(centre)}${zone}`,
    signal,
  ).then((communes) => {
    const c = communes[0] as PlaceSuggestion | undefined
    const meme = (t: string) => sansAccents(t).replace(/[^a-z0-9]/g, '')
    if (!c || c.lat == null || c.lng == null || meme(c.label) !== meme(reste))
      return []
    return autour({ lat: c.lat, lng: c.lng }, 4)
  })
  const [a, b2] = await Promise.all([
    parNom.catch(() => []),
    dansLaCommune.catch(() => []),
  ])
  return classerParGenre(
    fusionnerSuggestions([], [...b2, ...a], 30),
    genre,
    reste,
  )
}

const GOOGLE_LIEUX = import.meta.env.VITE_LIEUX_GOOGLE === 'on'

// Lieux déjà enregistrés dans Mooveee (clubs, écoles, points connus),
// par nom ou surnom (0069), les plus proches d'abord. Aucun appel extérieur.
async function chercherAnnuaire(
  query: string,
  centre: Point,
): Promise<Array<PlaceSuggestion>> {
  if (query.trim().length < 2) return []
  const { data } = await supabase.rpc('rechercher_annuaire', {
    p_texte: query,
    p_lat: centre.lat,
    p_lng: centre.lng,
  })
  return (data ?? []).slice(0, 4).map((p) => ({
    externalId: p.external_place_id,
    label: p.label,
    detail:
      [
        p.surnom ? `aussi appelé « ${p.surnom} »` : null,
        p.postal_code,
        p.municipality,
      ]
        .filter(Boolean)
        .join(' · ') || null,
    postalCode: p.postal_code,
    municipality: p.municipality,
    address: p.address,
    lat: p.lat,
    lng: p.lng,
    source: 'osm' as const,
  }))
}

/** Surnom d'un lieu (« Watducks », « le Wim ») : retrouvé ensuite par tous. */
export async function ajouterSurnom(
  placeId: string,
  surnom: string,
): Promise<void> {
  const { error } = await supabase.rpc('add_place_alias', {
    p_place: placeId,
    p_surnom: surnom,
  })
  if (error) throw new Error(messageErreur(error))
}

// Annuaire Mooveee, puis OpenStreetMap. Google seulement si activé.
// Une saisie qui ressemble à une adresse de maison n'est envoyée nulle
// part : le parent est invité à taper un nom de lieu public.
export async function rechercherLieux(
  query: string,
  centre: Point = CENTRE_BELGIQUE,
  signal?: AbortSignal,
): Promise<RechercheLieux> {
  if (adresseDeMaison(query)) return { suggestions: [], adresse: true }
  if (!GOOGLE_LIEUX) {
    const { genre, reste } = analyserRecherche(query)
    const [annuaire, osm, parGenre] = await Promise.all([
      chercherAnnuaire(query, centre).catch(() => []),
      searchPhoton(query, signal, centre),
      genre
        ? searchPhotonParGenre(query, genre, reste, signal, centre).catch(
            () => [],
          )
        : Promise.resolve([]),
    ])
    return {
      suggestions: fusionnerSuggestions(
        annuaire,
        fusionnerSuggestions([], [...parGenre, ...osm], 30),
      ),
      adresse: false,
    }
  }
  try {
    const { data, error } = await supabase.functions.invoke<{
      source: string
      adresse?: boolean
      suggestions?: Array<{
        placeId: string
        label: string
        detail: string | null
      }>
    }>('lieux', {
      body: { action: 'suggest', input: query, sessionToken: jeton(), centre },
    })
    if (!error && data?.source === 'google') {
      return {
        adresse: data.adresse === true,
        suggestions: (data.suggestions ?? []).map((g) => ({
          externalId: `google:${g.placeId}`,
          label: g.label,
          detail: g.detail,
          postalCode: null,
          municipality: null,
          lat: null,
          lng: null,
          source: 'google' as const,
        })),
      }
    }
  } catch {
    // Fonction indisponible : secours OpenStreetMap.
  }
  return {
    suggestions: await searchPhoton(query, signal, centre),
    adresse: false,
  }
}

/** Compatibilité : suggestions seules. */
export async function searchPlaces(
  query: string,
  signal?: AbortSignal,
  centre: Point = CENTRE_BELGIQUE,
): Promise<Array<PlaceSuggestion>> {
  return (await rechercherLieux(query, centre, signal)).suggestions
}

// Fiche d'un lieu Google choisi : adresse, commune, code postal, position.
async function completerGoogle(
  suggestion: PlaceSuggestion,
): Promise<PlaceSuggestion> {
  const placeId = suggestion.externalId.replace(/^google:/, '')
  const { data, error } = await supabase.functions.invoke<{
    source: string
    refuse?: boolean
    lieu?: {
      address: string | null
      lat: number | null
      lng: number | null
      postalCode: string | null
      municipality: string | null
    }
  }>('lieux', {
    body: { action: 'details', placeId, sessionToken: jeton() },
  })
  finDeSession()
  if (error || !data) throw new Error('Lieu indisponible pour le moment.')
  if (data.refuse) {
    throw new Error(
      'Ce résultat est une adresse de maison : choisissez un lieu public.',
    )
  }
  if (!data.lieu) return suggestion
  return {
    ...suggestion,
    address: data.lieu.address,
    lat: data.lieu.lat,
    lng: data.lieu.lng,
    postalCode: data.lieu.postalCode,
    municipality: data.lieu.municipality,
  }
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
  if (existing.data) {
    finDeSession()
    return existing.data.id
  }

  // Lieu Google pas encore connu : une seule fiche demandée, puis le lieu
  // est partagé par tous (plus aucun appel pour ce lieu).
  if (
    suggestion.source === 'google' ||
    suggestion.externalId.startsWith('google:')
  ) {
    suggestion = await completerGoogle(suggestion)
  }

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
      address: suggestion.address ?? null,
      coords_source:
        suggestion.lat == null
          ? null
          : suggestion.externalId.startsWith('google:')
            ? 'google'
            : 'osm',
      coords_at: suggestion.lat == null ? null : new Date().toISOString(),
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

export interface LieuComplet {
  id: string
  label: string
  address: string | null
  municipality: string | null
  postalCode: string | null
  lat: number | null
  lng: number | null
}

/** Lieu partagé complet (création d'un cercle, point de rendez-vous). */
export async function lireLieu(placeId: string): Promise<LieuComplet | null> {
  const { data } = await supabase
    .from('places')
    .select('id, label, address, municipality, postal_code, lat, lng')
    .eq('id', placeId)
    .maybeSingle()
  if (!data) return null
  return {
    id: data.id,
    label: data.label,
    address: data.address,
    municipality: data.municipality,
    postalCode: data.postal_code,
    lat: data.lat == null ? null : Number(data.lat),
    lng: data.lng == null ? null : Number(data.lng),
  }
}

// ---------------------------------------------------------------------------
// « Vous ne trouvez pas ? Ajouter ce lieu » (topo de Stéphane, point 10).
// ---------------------------------------------------------------------------

export interface RueGeocodee {
  lat: number
  lng: number
  municipality: string | null
  postalCode: string | null
}

/** Position d'une rue (sans numéro) par Photon, la plus proche du centre. */
export async function geocoderRue(
  rue: string,
  centre: Point = CENTRE_BELGIQUE,
): Promise<RueGeocodee | null> {
  if (adresseDeMaison(rue)) return null
  const b = bboxRecherche('xxxxxxxx', centre)
  const url =
    `${PHOTON_URL}?q=${encodeURIComponent(rue)}&lang=fr&limit=3` +
    `&layer=street&layer=locality&layer=district&layer=city` +
    `&lat=${centre.lat.toFixed(2)}&lon=${centre.lng.toFixed(2)}` +
    `&bbox=${b.minLng.toFixed(3)},${b.minLat.toFixed(3)},${b.maxLng.toFixed(3)},${b.maxLat.toFixed(3)}`
  const response = await fetch(url)
  if (!response.ok) return null
  const payload = (await response.json()) as { features?: Array<PhotonFeature> }
  const f = payload.features?.[0]
  const coords = f?.geometry?.coordinates
  if (!f || !coords) return null
  return {
    lat: coords[1],
    lng: coords[0],
    municipality: f.properties?.city ?? f.properties?.state ?? null,
    postalCode: f.properties?.postcode ?? null,
  }
}

export interface NouveauLieu {
  label: string
  aliases: Array<string>
  type: TypeLieuParent
  rue: string
  lat: number
  lng: number
  site: string | null
  municipality: string | null
  postalCode: string | null
}

export interface ResultatAjoutLieu {
  id: string
  label: string
  /** Un lieu existe déjà à moins de 100 m : rien n'a été créé. */
  doublon: boolean
}

/**
 * Lieu ajouté par un parent : visible par son foyer seulement, jusqu'à ce
 * qu'une autre famille le choisisse. Le site web est gardé, pas affiché.
 */
export async function ajouterLieuParent(
  householdId: string,
  lieu: NouveauLieu,
  forcer = false,
): Promise<ResultatAjoutLieu> {
  const { data, error } = await supabase.rpc('add_parent_place', {
    p_label: lieu.label,
    p_aliases: lieu.aliases,
    p_type: lieu.type,
    p_street: lieu.rue,
    p_lat: lieu.lat,
    p_lng: lieu.lng,
    p_website: lieu.site ?? '',
    p_force: forcer,
    p_municipality: lieu.municipality ?? undefined,
    p_postal_code: lieu.postalCode ?? undefined,
    p_household: householdId,
  })
  if (error) throw new Error(messageErreur(error))
  const r = data as { id?: string; label?: string; doublon?: boolean } | null
  if (!r?.id || !r.label) throw new Error('Lieu non enregistré.')
  return { id: r.id, label: r.label, doublon: r.doublon === true }
}
