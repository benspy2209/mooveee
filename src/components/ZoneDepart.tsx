// Lot 14 (étape 2) : zone de départ du parent. Une commune (son centre
// public, jamais un domicile) et un rayon au-dessus d'un minimum adapté au
// lieu (ville 2 km, campagne 5 km), avec l'accord explicite du parent.
// La zone sert à proposer des trajets proches ; elle n'est jamais montrée
// aux cercles. Seule une distance arrondie au km sort, pour l'élargissement
// par un intermédiaire (lot 16, refusable dans Mon foyer).
import { useEffect, useRef, useState } from 'react'
import { MapPin } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { messageErreur } from '@/lib/erreurs'
import {
  RAYON_MAX_KM,
  RAYON_MIN_KM,
  bboxRecherche,
  rayonValide,
  trierParDistance,
  typeLieuOsm,
} from '@/lib/zone'
import { CENTRE_BELGIQUE } from '@/lib/places'
import type { TypeLieu } from '@/lib/zone'

const CARTE =
  'rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 text-sm text-[var(--forest)]'
const CHAMP = 'mt-1 w-full field-lagoon px-3 py-2 text-sm'

interface Commune {
  nom: string
  detail: string | null
  lat: number
  lng: number
  type: TypeLieu
}

async function chercherCommunes(
  q: string,
  signal: AbortSignal,
): Promise<Array<Commune>> {
  // Une commune se cherche au moins dans toute la Belgique, puis chez les
  // voisins quand la saisie s'allonge.
  const b = bboxRecherche(q.length <= 3 ? 'xxxx' : q, CENTRE_BELGIQUE)
  const url =
    `https://photon.komoot.io/api?q=${encodeURIComponent(q)}&lang=fr&limit=6` +
    `&osm_tag=place:city&osm_tag=place:town&osm_tag=place:village` +
    `&bbox=${b.minLng},${b.minLat},${b.maxLng},${b.maxLat}`
  const r = await fetch(url, { signal })
  if (!r.ok) return []
  const data = (await r.json()) as {
    features?: Array<{
      geometry?: { coordinates?: [number, number] }
      properties?: {
        name?: string
        osm_value?: string
        postcode?: string
        state?: string
      }
    }>
  }
  const liste: Array<Commune> = []
  for (const f of data.features ?? []) {
    const p = f.properties ?? {}
    const c = f.geometry?.coordinates
    if (!p.name || !c) continue
    liste.push({
      nom: p.name,
      detail: p.state ?? null,
      lat: c[1],
      lng: c[0],
      type: typeLieuOsm(p.osm_value),
    })
  }
  return trierParDistance(liste, CENTRE_BELGIQUE)
}

export function ZoneDepart({ userId }: { userId: string }) {
  const [charge, setCharge] = useState(false)
  const [actuelle, setActuelle] = useState<{
    commune: string
    rayon: number
  } | null>(null)
  const [saisie, setSaisie] = useState('')
  const [choix, setChoix] = useState<Commune | null>(null)
  const [propositions, setPropositions] = useState<Array<Commune>>([])
  const [rayon, setRayon] = useState(5)
  const [accord, setAccord] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    void supabase
      .from('users')
      .select('zone_commune, zone_rayon_km')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.zone_commune) {
          setActuelle({
            commune: data.zone_commune,
            rayon: Number(data.zone_rayon_km),
          })
        }
        setCharge(true)
      })
  }, [userId])

  function taper(v: string) {
    setSaisie(v)
    setChoix(null)
    abortRef.current?.abort()
    if (v.trim().length < 2) {
      setPropositions([])
      return
    }
    const c = new AbortController()
    abortRef.current = c
    void chercherCommunes(v.trim(), c.signal)
      .then(setPropositions)
      .catch(() => undefined)
  }

  function choisir(c: Commune) {
    setChoix(c)
    setSaisie(c.nom)
    setPropositions([])
    setRayon((r) => Math.max(r, RAYON_MIN_KM[c.type]))
  }

  async function enregistrer() {
    if (!choix) return
    setErreur(null)
    setMessage(null)
    const { error } = await supabase.rpc('set_departure_zone', {
      p_commune: choix.nom,
      p_lat: choix.lat,
      p_lng: choix.lng,
      p_type: choix.type,
      p_rayon: rayon,
    })
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setActuelle({ commune: choix.nom, rayon })
    setChoix(null)
    setSaisie('')
    setAccord(false)
    setMessage('Zone enregistrée.')
  }

  async function retirer() {
    setErreur(null)
    const { error } = await supabase.rpc('set_departure_zone', {
      p_commune: null as unknown as string,
      p_lat: null as unknown as number,
      p_lng: null as unknown as number,
      p_type: null as unknown as string,
      p_rayon: null as unknown as number,
    })
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setActuelle(null)
    setMessage('Zone retirée.')
  }

  if (!charge) return null
  const minimum = choix ? RAYON_MIN_KM[choix.type] : RAYON_MIN_KM.ville
  return (
    <section className={CARTE}>
      <h2 className="flex items-center gap-2 font-bold">
        <MapPin aria-hidden className="h-5 w-5" />
        Ma zone de départ (facultatif)
      </h2>
      <p className="mt-1 text-gray-700">
        Indiquez votre commune et la taille de la zone : Mooveee s’en sert pour
        vous proposer des trajets proches. Jamais votre adresse, et les autres
        familles ne voient pas cette zone.
      </p>
      {actuelle && (
        <div className="mt-3 flex items-center justify-between rounded-xl bg-[var(--menthe)] px-3 py-2">
          <span>
            {actuelle.commune}, {actuelle.rayon} km autour
          </span>
          <button
            type="button"
            onClick={() => void retirer()}
            className="text-xs font-semibold underline"
          >
            Retirer
          </button>
        </div>
      )}
      <label className="mt-3 block text-xs font-semibold">
        {actuelle ? 'Changer de commune' : 'Commune'}
        <input
          value={saisie}
          onChange={(e) => taper(e.target.value)}
          placeholder="Ex. : Waterloo"
          autoComplete="off"
          className={CHAMP}
        />
      </label>
      {propositions.length > 0 && (
        <ul className="mt-1 rounded-xl border border-[var(--bordure)] bg-white">
          {propositions.map((c) => (
            <li key={`${c.nom}-${c.lat}`}>
              <button
                type="button"
                onClick={() => choisir(c)}
                className="block w-full px-3 py-2 text-left hover:bg-[var(--menthe)]"
              >
                {c.nom}
                {c.detail ? (
                  <span className="text-gray-500"> · {c.detail}</span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      )}
      {choix && (
        <>
          <label className="mt-3 block text-xs font-semibold">
            Taille de la zone : {rayon} km
            <input
              type="range"
              min={minimum}
              max={RAYON_MAX_KM}
              step={1}
              value={rayon}
              onChange={(e) => setRayon(Number(e.target.value))}
              className="mt-1 w-full"
            />
          </label>
          <p className="text-xs text-gray-600">
            Minimum {minimum} km pour une{' '}
            {choix.type === 'ville' ? 'ville' : 'commune rurale'}, pour que
            votre domicile ne puisse pas être deviné.
          </p>
          <label className="mt-3 flex items-start gap-2">
            <input
              type="checkbox"
              checked={accord}
              onChange={(e) => setAccord(e.target.checked)}
              className="mt-1"
            />
            <span>
              J’accepte que Mooveee utilise cette zone pour me proposer des
              trajets proches.
            </span>
          </label>
          <button
            type="button"
            disabled={!accord || !rayonValide(choix.type, rayon)}
            onClick={() => void enregistrer()}
            className="mt-3 btn-lagoon px-4 py-2.5 text-sm font-semibold"
          >
            Enregistrer ma zone
          </button>
        </>
      )}
      {erreur && <p className="mt-2 text-red-700">{erreur}</p>}
      {message && <p className="mt-2 text-gray-700">{message}</p>}
    </section>
  )
}
