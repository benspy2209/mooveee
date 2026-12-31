// trace — Lot C6 (retour du 30/12) : itinéraire PAR LES RUES entre 2 à 4
// points publics (rendez-vous, activité, point habituel), pour dessiner le
// trait sur la carte et calculer le détour « environ ».
//
// Règles :
// - Seulement des coordonnées, arrondies à trois décimales (une centaine
//   de mètres). Jamais de nom, d'adresse, d'identifiant d'enfant ou de
//   famille. Le client n'envoie que des points PUBLICS (jamais un domicile).
// - Moteur OSRM sur OpenStreetMap. URL dans OSRM_URL ; défaut : le serveur
//   public de FOSSGIS (routing.openstreetmap.de), dont la politique d'usage
//   impose : au plus une requête par seconde, pas d'usage intensif, un
//   User-Agent valide, l'attribution OpenStreetMap. Il convient à un pilote
//   de quelques familles, PAS à la production (voir
//   docs/cartes-itineraires-2026-12.md).
// - Les résultats Google Routes ne servent jamais ici : les conditions
//   Google interdisent de les afficher sur une carte non Google.
// - Limite de débit simple : par parent connecté, et une requête par
//   seconde vers le serveur public.
// - Journaux : coordonnées arrondies, distance, statut. Rien d'autre.
//
// À déployer AVEC verify_jwt ; vérifie en plus un parent CONNECTÉ (la clé
// publique anon passe verify_jwt, elle ne suffit pas).

import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const OSRM_DEFAUT = 'https://routing.openstreetmap.de/routed-car'
const SEUIL_KM = 60
const PAR_MINUTE = 20
const USER_AGENT = 'Mooveee/1.0 (+https://www.mooveee.app)'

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

// Limites en mémoire de l'instance : simples, suffisantes pour un pilote.
const appelsParParent = new Map<string, number[]>()
let dernierAppelPublic = 0

function depasseLimite(userId: string): boolean {
  const maintenant = Date.now()
  const recents = (appelsParParent.get(userId) ?? []).filter(
    (t) => maintenant - t < 60_000,
  )
  if (recents.length >= PAR_MINUTE) {
    appelsParParent.set(userId, recents)
    return true
  }
  recents.push(maintenant)
  appelsParParent.set(userId, recents)
  return false
}

async function attendreTourPublic() {
  const attente = dernierAppelPublic + 1100 - Date.now()
  if (attente > 0) await new Promise((r) => setTimeout(r, attente))
  dernierAppelPublic = Date.now()
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS')
    return new Response('ok', { headers: CORS_HEADERS })
  if (req.method !== 'POST')
    return json({ error: 'Méthode non autorisée.' }, 405)

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  )
  const jeton = (req.headers.get('Authorization') ?? '').replace(
    /^Bearer\s+/i,
    '',
  )
  const { data: session } = await admin.auth.getUser(jeton)
  if (!session.user) return json({ error: 'Connexion requise.' }, 401)

  let body: { points?: unknown }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Requête invalide.' }, 400)
  }
  const bruts = Array.isArray(body.points) ? body.points : []
  if (bruts.length < 2 || bruts.length > 4 || !bruts.every(valide)) {
    return json({ error: 'Entre deux et quatre points valides.' }, 400)
  }
  const points = (bruts as Point[]).map(arrondi)
  let km = 0
  for (let i = 1; i < points.length; i++)
    km += distanceKm(points[i - 1], points[i])
  km = Math.round(km * 10) / 10
  if (km > SEUIL_KM) {
    console.log(
      JSON.stringify({ points, km, appel: false, raison: 'trop_loin' }),
    )
    return json({ source: 'trop_loin', km })
  }
  if (depasseLimite(session.user.id)) {
    return json({ error: 'Trop de demandes, réessayez dans une minute.' }, 429)
  }

  const base = (Deno.env.get('OSRM_URL') ?? OSRM_DEFAUT).replace(/\/$/, '')
  if (base === OSRM_DEFAUT) await attendreTourPublic()
  const chemin = points.map((p) => `${p.lng},${p.lat}`).join(';')
  const url = `${base}/route/v1/driving/${chemin}?overview=full&geometries=geojson&steps=false`

  let reponse: Response
  try {
    reponse = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Referer: 'https://www.mooveee.app' },
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    console.log(
      JSON.stringify({ points, km, appel: true, statut: 'injoignable' }),
    )
    return json({ source: 'indisponible', km })
  }
  console.log(
    JSON.stringify({ points, km, appel: true, statut: reponse.status }),
  )
  if (!reponse.ok) return json({ source: 'indisponible', km })

  const data = (await reponse.json()) as {
    code?: string
    routes?: Array<{
      duration?: number
      distance?: number
      geometry?: { type: string; coordinates: Array<[number, number]> }
      legs?: Array<{ duration?: number; distance?: number }>
    }>
  }
  const r = data.routes?.[0]
  if (data.code !== 'Ok' || !r?.geometry)
    return json({ source: 'indisponible', km })
  return json({
    source: 'osrm',
    minutes: Math.round((r.duration ?? 0) / 60),
    km: Math.round((r.distance ?? 0) / 100) / 10,
    coordinates: r.geometry.coordinates,
    etapes: (r.legs ?? []).map((l) => ({
      minutes: Math.round((l.duration ?? 0) / 60),
      km: Math.round((l.distance ?? 0) / 100) / 10,
    })),
  })
})
