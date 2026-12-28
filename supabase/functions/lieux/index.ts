// lieux — recherche Google des lieux publics (demande de Stéphane, 27/12/2026).
//
// Deux actions :
// - suggest : Autocomplete (New), avec un jeton de session. Les frappes
//   d'une session terminée par un choix ne sont pas facturées : seule la
//   fiche du lieu l'est (Place Details, champs « Essentials »).
// - details : fiche du lieu choisi (adresse, commune, code postal,
//   position), mêmes jeton de session.
//
// Règles :
// - Lieux PUBLICS uniquement. Une saisie qui ressemble à une adresse de
//   maison (« rue des Lilas 12 ») n'est jamais envoyée à Google ; les
//   suggestions de type adresse précise (street_address, premise,
//   subpremise) sont écartées.
// - Aucune donnée nominative : seulement le texte tapé et un centre
//   arrondi à deux décimales (un kilomètre). Jamais de nom, d'enfant, de
//   foyer.
// - Journaux : longueur de la saisie et statut, jamais le texte.
// - Chaque appel est compté par mois (record_api_call). Au-delà du plafond
//   mensuel, ou sans clé, ou si Google refuse : réponse « indisponible »,
//   l'application retombe sur la recherche OpenStreetMap.
// - Déployée AVEC verify_jwt, et vérifie en plus un parent CONNECTÉ.

import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// Plafonds mensuels prudents, sous les volumes gratuits annoncés par Google.
const PLAFOND_SUGGEST = 8000
const PLAFOND_DETAILS = 4000
const TYPES_EXCLUS = new Set(['street_address', 'premise', 'subpremise'])

const RUES =
  '(rue|avenue|av|chauss[ée]e|ch[ée]e|dr[èe]ve|boulevard|bd|chemin|clos|square|all[ée]e|impasse|sentier|place|quai|route|straat|laan|weg|plein|dreef|steenweg|lei|baan)'
const NUMERO_APRES = new RegExp(
  `(^|[^\\p{L}])${RUES}(?=[^\\p{L}]|$)[^0-9]*[^0-9\\p{L}][0-9]+ *[a-z]? *(,|$|bte|bus|bo[iî]te|/)`,
  'iu',
)
const NUMERO_AVANT = new RegExp(`^ *[0-9]+ *[a-z]? *,? *${RUES}(?=[^\\p{L}]|$)`, 'iu')
const NUMERO_SOUDE = /\p{L}(straat|laan|weg|plein|dreef|steenweg|lei|baan|kaai|singel) *[0-9]+ *[a-z]? *(,|$|bte|bus|\/)/iu
const NUMERO_EXPLICITE = /(n°|num[ée]ro) *[0-9]+/iu

function adresseDeMaison(texte: string): boolean {
  return (
    NUMERO_APRES.test(texte) ||
    NUMERO_AVANT.test(texte) ||
    NUMERO_SOUDE.test(texte) ||
    NUMERO_EXPLICITE.test(texte)
  )
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

interface Corps {
  action?: string
  input?: unknown
  placeId?: unknown
  sessionToken?: unknown
  centre?: { lat?: unknown; lng?: unknown }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée.' }, 405)

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  )
  const jeton = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { data: session } = await admin.auth.getUser(jeton)
  if (!session.user) return json({ error: 'Connexion requise.' }, 401)

  let body: Corps
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Requête invalide.' }, 400)
  }
  const sessionToken =
    typeof body.sessionToken === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(body.sessionToken)
      ? body.sessionToken
      : undefined

  // Dossier budget du 27/12 : recherche Google coupée tant que les
  // conditions Google (EEE) ne sont pas confirmées par la juriste.
  if (Deno.env.get('LIEUX_GOOGLE') !== 'on') {
    return json({ source: 'indisponible', raison: 'coupe' })
  }
  const cle = Deno.env.get('GOOGLE_MAPS_KEY')
  if (!cle) return json({ source: 'indisponible', raison: 'sans_cle' })

  const mois = new Date().toISOString().slice(0, 7) + '-01'
  async function sousPlafond(service: string, plafond: number): Promise<boolean> {
    const { data } = await admin
      .from('api_calls_monthly')
      .select('calls')
      .eq('month', mois)
      .eq('service', service)
      .maybeSingle()
    return (data?.calls ?? 0) < plafond
  }

  if (body.action === 'suggest') {
    const input = typeof body.input === 'string' ? body.input.trim().slice(0, 100) : ''
    if (input.length < 2) return json({ source: 'google', suggestions: [] })
    if (adresseDeMaison(input)) {
      console.log(JSON.stringify({ action: 'suggest', longueur: input.length, appel: false, raison: 'adresse' }))
      return json({ source: 'google', suggestions: [], adresse: true })
    }
    if (!(await sousPlafond('google_places_suggest', PLAFOND_SUGGEST))) {
      return json({ source: 'indisponible', raison: 'plafond' })
    }
    const lat = Number(body.centre?.lat)
    const lng = Number(body.centre?.lng)
    const centreValide =
      Number.isFinite(lat) && Number.isFinite(lng) && lat > 47 && lat < 54 && lng > 1.5 && lng < 9.5
    const reponse = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': cle },
      body: JSON.stringify({
        input,
        sessionToken,
        languageCode: 'fr',
        includedRegionCodes: ['be', 'fr', 'nl', 'lu', 'de'],
        ...(centreValide
          ? {
              locationBias: {
                circle: {
                  center: {
                    latitude: Math.round(lat * 100) / 100,
                    longitude: Math.round(lng * 100) / 100,
                  },
                  radius: 30000,
                },
              },
            }
          : {}),
      }),
    })
    const { data: total } = await admin.rpc('record_api_call', { p_service: 'google_places_suggest' })
    console.log(JSON.stringify({ action: 'suggest', longueur: input.length, appel: true, statut: reponse.status, mois: total }))
    if (!reponse.ok) return json({ source: 'indisponible', raison: `google_${reponse.status}` })
    const data = (await reponse.json()) as {
      suggestions?: Array<{
        placePrediction?: {
          placeId?: string
          text?: { text?: string }
          structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } }
          types?: Array<string>
        }
      }>
    }
    const suggestions = (data.suggestions ?? [])
      .map((s) => s.placePrediction)
      .filter((p) => p?.placeId && !(p.types ?? []).some((t) => TYPES_EXCLUS.has(t)))
      .slice(0, 6)
      .map((p) => ({
        placeId: p!.placeId,
        label: p!.structuredFormat?.mainText?.text ?? p!.text?.text ?? '',
        detail: p!.structuredFormat?.secondaryText?.text ?? null,
        types: p!.types ?? [],
      }))
    return json({ source: 'google', suggestions })
  }

  if (body.action === 'details') {
    const placeId = typeof body.placeId === 'string' && /^[A-Za-z0-9_-]{10,300}$/.test(body.placeId)
      ? body.placeId
      : null
    if (!placeId) return json({ error: 'Lieu invalide.' }, 400)
    if (!(await sousPlafond('google_places_details', PLAFOND_DETAILS))) {
      return json({ source: 'indisponible', raison: 'plafond' })
    }
    const url = new URL(`https://places.googleapis.com/v1/places/${placeId}`)
    url.searchParams.set('languageCode', 'fr')
    if (sessionToken) url.searchParams.set('sessionToken', sessionToken)
    const reponse = await fetch(url, {
      headers: {
        'X-Goog-Api-Key': cle,
        'X-Goog-FieldMask': 'id,formattedAddress,location,addressComponents,types',
      },
    })
    const { data: total } = await admin.rpc('record_api_call', { p_service: 'google_places_details' })
    console.log(JSON.stringify({ action: 'details', appel: true, statut: reponse.status, mois: total }))
    if (!reponse.ok) return json({ source: 'indisponible', raison: `google_${reponse.status}` })
    const d = (await reponse.json()) as {
      id?: string
      formattedAddress?: string
      location?: { latitude?: number; longitude?: number }
      addressComponents?: Array<{ longText?: string; types?: Array<string> }>
      types?: Array<string>
    }
    if ((d.types ?? []).some((t) => TYPES_EXCLUS.has(t))) {
      return json({ source: 'google', refuse: true })
    }
    const composant = (type: string) =>
      d.addressComponents?.find((c) => c.types?.includes(type))?.longText ?? null
    return json({
      source: 'google',
      lieu: {
        placeId: d.id ?? placeId,
        address: d.formattedAddress ?? null,
        lat: d.location?.latitude ?? null,
        lng: d.location?.longitude ?? null,
        postalCode: composant('postal_code'),
        municipality: composant('locality') ?? composant('postal_town') ?? composant('administrative_area_level_2'),
      },
    })
  }

  return json({ error: 'Action inconnue.' }, 400)
})
