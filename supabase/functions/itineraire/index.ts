// itineraire — Lot 14 (étape 2) : durée de trajet en voiture entre deux
// points, pour juger un détour (lot 15).
//
// Règles (dossier étape 2, lot 14) :
// - Aucune donnée nominative envoyée à Google : seulement deux paires de
//   coordonnées, arrondies à trois décimales (une centaine de mètres).
//   Jamais de nom, d'adresse, d'identifiant d'enfant ou de famille.
// - Filtre à vol d'oiseau AVANT l'appel : au-delà de 40 km, pas d'appel.
// - Chaque appel réel est compté par mois (record_api_call, clé de service).
// - Journaux : coordonnées arrondies et distance, rien d'autre.
// - Sans secret GOOGLE_MAPS_KEY, la fonction répond une estimation
//   (distance × 1,3 à 40 km/h) marquée « estimation ».
//
// Déployée AVEC verify_jwt, et vérifie en plus un parent CONNECTÉ : la clé
// publique de l'application (anon) passe verify_jwt, elle ne suffit pas.

import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const SEUIL_KM = 40
// Plafond mensuel d'appels Google Routes (alerte budget à 5 € posée sur
// le compte Google). Au-delà : estimation, aucun appel.
const PLAFOND_ROUTES = 4000

interface Point {
  lat: number
  lng: number
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

function arrondi(p: Point): Point {
  return {
    lat: Math.round(p.lat * 1000) / 1000,
    lng: Math.round(p.lng * 1000) / 1000,
  }
}

function valide(p: unknown): p is Point {
  const q = p as Point
  return (
    typeof q?.lat === 'number' &&
    typeof q?.lng === 'number' &&
    Math.abs(q.lat) <= 90 &&
    Math.abs(q.lng) <= 180
  )
}

function distanceKm(a: Point, b: Point): number {
  const R = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

function estimation(km: number) {
  return { minutes: Math.round(((km * 1.3) / 40) * 60), source: 'estimation' }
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

  let body: { from?: unknown; to?: unknown }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Requête invalide.' }, 400)
  }
  if (!valide(body.from) || !valide(body.to)) {
    return json({ error: 'Coordonnées invalides.' }, 400)
  }
  const from = arrondi(body.from)
  const to = arrondi(body.to)
  const km = Math.round(distanceKm(from, to) * 10) / 10

  if (km > SEUIL_KM) {
    console.log(JSON.stringify({ from, to, km, appel: false, raison: 'vol_oiseau' }))
    return json({ km, minutes: null, source: 'trop_loin' })
  }

  const cle = Deno.env.get('GOOGLE_MAPS_KEY')
  if (!cle) {
    console.log(JSON.stringify({ from, to, km, appel: false, raison: 'sans_cle' }))
    return json({ km, ...estimation(km) })
  }

  const mois = new Date().toISOString().slice(0, 7) + '-01'
  const { data: compte } = await admin
    .from('api_calls_monthly')
    .select('calls')
    .eq('month', mois)
    .eq('service', 'google_routes')
    .maybeSingle()
  if ((compte?.calls ?? 0) >= PLAFOND_ROUTES) {
    console.log(JSON.stringify({ from, to, km, appel: false, raison: 'plafond' }))
    return json({ km, ...estimation(km) })
  }

  const reponse = await fetch(
    'https://routes.googleapis.com/directions/v2:computeRoutes',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': cle,
        'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters',
      },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: from.lat, longitude: from.lng } } },
        destination: { location: { latLng: { latitude: to.lat, longitude: to.lng } } },
        travelMode: 'DRIVE',
      }),
    },
  )

  const { data: total } = await admin.rpc('record_api_call', {
    p_service: 'google_routes',
  })
  console.log(JSON.stringify({ from, to, km, appel: true, statut: reponse.status, mois: total }))

  if (!reponse.ok) return json({ km, ...estimation(km) })
  const data = (await reponse.json()) as {
    routes?: Array<{ duration?: string; distanceMeters?: number }>
  }
  const secondes = Number.parseInt(data.routes?.[0]?.duration ?? '', 10)
  if (!Number.isFinite(secondes)) return json({ km, ...estimation(km) })
  return json({ km, minutes: Math.round(secondes / 60), source: 'google' })
})
