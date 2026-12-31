import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ChevronDown, CircleCheck, LocateFixed, Pencil } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import {
  BRUSSELS_TZ,
  fromBrusselsWallClock,
  toBrusselsWallClock,
} from '@/lib/trips'
import { BoutonBas, TitreEcran } from '@/components/ui-mooveee'
import { messageErreur } from '@/lib/erreurs'
import { PlaceField } from '@/components/PlaceField'
import { AnneauMacaron } from '@/components/Macaron'
import { LaisserMaPlace } from '@/components/LaisserMaPlace'
import {
  departRegulierLeJour,
  macaronConducteur,
  prochaineOccurrence,
} from '@/lib/aide-chemin'
import { PHRASE_MACARON, SEUIL_HORS_CHEMIN } from '@/lib/macaron'
import { PublishSection } from './semaine'
import { Carte } from '@/components/Carte'
import { SelecteurVue, useVueMemorisee } from '@/components/ListeCarte'
import { calculerDetour, texteDetour } from '@/lib/trace'
import type { Epingle, Trait } from '@/components/Carte'
import type { MacaronConducteur } from '@/lib/aide-chemin'
import type { TrajetRegulier } from '@/components/LaisserMaPlace'
import type { PlaceValue } from '@/components/PlaceField'
import type { Point } from '@/lib/zone'
import type { Database } from '@/types/database'

// « Je peux emmener un enfant » (retour complet de Stéphane, 30/12, B2 et
// D1). L'écran ouvre DIRECTEMENT les demandes sur mon chemin. En haut,
// une ligne modifiable « Je pars maintenant · vers… » : on la touche pour
// choisir un autre moment, une destination de l'annuaire, un de mes
// trajets (où je conduis) ou un de mes trajets réguliers, en un appui.
// Chaque demande a son macaron : le pourcentage mesure le TRAJET (heure,
// détour, places, retour), jamais la personne ; sous 50 %, gris « hors de
// votre chemin ». Le départ du conducteur pour le calcul : son trajet
// régulier, son point habituel (C4), ou sa position du moment, lue sur
// appui, gardée en mémoire le temps de l'écran, jamais enregistrée.
// Jamais le prénom d'un enfant d'une autre famille, jamais d'adresse :
// needs_for_me et needs_for_me_details (0077) ne renvoient que des lieux
// publics.

export const Route = createFileRoute('/_authed/aider')({
  component: AiderPage,
})

type TripDirection = Database['public']['Enums']['trip_direction']
type TripStatus = Database['public']['Enums']['trip_status']
type Demande = Database['public']['Functions']['needs_for_me']['Returns'][0]
type Details =
  Database['public']['Functions']['needs_for_me_details']['Returns'][0]

// Mêmes colonnes que la semaine : PublishSection les attend.
interface Trajet {
  id: string
  activity_id: string | null
  covered_by_trip_id?: string | null
  direction: TripDirection
  status: TripStatus
  driver_id: string | null
  scheduled_at: string
  origin_label: string | null
  destination_label: string | null
  destination_lat: number | null
  destination_lng: number | null
  hub_id: string | null
  published_to_hub: boolean
  seats_total: number | null
  seats_available: number | null
  meeting_point_id: string | null
  departure_zone: string | null
  linked_trip_id: string | null
  has_children: boolean
  activities: { label: string } | null
  trip_children: Array<{ child_id: string }>
}

interface Cercle {
  id: string
  name: string
  place_label: string | null
}

interface Regulier extends TrajetRegulier {
  from: Point | null
  to: Point | null
}

// Le moment et la destination choisis en haut de l'écran.
type Selection =
  | { type: 'maintenant' }
  | { type: 'jour'; jour: 'aujourdhui' | 'demain'; heure: string }
  | { type: 'trajet'; trajetId: string }
  | { type: 'regulier'; regulierId: string }

// Même fenêtre que la détection de besoins proches (0013) : 90 minutes.
const FENETRE_MS = 90 * 60 * 1000
const NB_TRAJETS = 6

const p2 = (n: number) => String(n).padStart(2, '0')

function point(lat: unknown, lng: unknown): Point | null {
  const a = Number(lat)
  const b = Number(lng)
  return lat != null && lng != null && Number.isFinite(a) && Number.isFinite(b)
    ? { lat: a, lng: b }
    : null
}

// « Lundi 4 janvier · 14 h 09 » : date complète, une seule fois (A6).
function dateComplete(iso: string): string {
  const d = new Date(iso)
  const j = d.toLocaleDateString('fr-BE', {
    timeZone: BRUSSELS_TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const h = d
    .toLocaleTimeString('fr-BE', {
      timeZone: BRUSSELS_TZ,
      hour: '2-digit',
      minute: '2-digit',
    })
    .replace(':', ' h ')
  return `${j.charAt(0).toUpperCase()}${j.slice(1)} · ${h}`
}

function heureCourte(d: Date): string {
  return d
    .toLocaleTimeString('fr-BE', {
      timeZone: BRUSSELS_TZ,
      hour: '2-digit',
      minute: '2-digit',
    })
    .replace(':', ' h ')
}

function AiderPage() {
  const { user } = useAuth()
  const userId = user?.id ?? null

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [householdId, setHouseholdId] = useState<string | null>(null)
  const [trajets, setTrajets] = useState<Array<Trajet>>([])
  const [reguliers, setReguliers] = useState<Array<Regulier>>([])
  const [cercles, setCercles] = useState<Array<Cercle>>([])
  const [demandes, setDemandes] = useState<Array<Demande>>([])
  const [details, setDetails] = useState<Map<string, Details>>(new Map())
  const [ecartees, setEcartees] = useState<Set<string>>(new Set())
  const [habituel, setHabituel] = useState<{ label: string; p: Point } | null>(
    null,
  )
  const [position, setPosition] = useState<Point | null>(null)
  const [selection, setSelection] = useState<Selection>({ type: 'maintenant' })
  const [vers, setVers] = useState<PlaceValue>({ placeId: null, label: '' })
  const [versPoint, setVersPoint] = useState<Point | null>(null)
  const [reglage, setReglage] = useState(false)
  // C6 + D1 : détours calculés par les rues (sinon estimation à vol d'oiseau).
  const [rues, setRues] = useState<
    Map<
      string,
      {
        minutes: number
        km: number
        habituel: Array<[number, number]>
        avec: Array<[number, number]>
        parLesRues: boolean
      }
    >
  >(new Map())
  const [vue, setVue] = useVueMemorisee('aider')
  const [choisie, setChoisie] = useState<string | null>(null)

  const chargerDemandes = useCallback(async () => {
    const [d, det, ec] = await Promise.all([
      supabase.rpc('needs_for_me'),
      supabase.rpc('needs_for_me_details'),
      supabase.from('need_dismissals').select('need_id'),
    ])
    if (d.error) {
      setLoadError(messageErreur(d.error))
      return
    }
    setDemandes(d.data)
    setDetails(new Map((det.data ?? []).map((x) => [x.need_id, x])))
    setEcartees(new Set((ec.data ?? []).map((x) => x.need_id)))
  }, [])

  const load = useCallback(async () => {
    if (!userId) return
    setLoadError(null)

    const { data: membership, error: membershipError } = await supabase
      .from('household_members')
      .select('household_id')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle()
    if (membershipError) {
      setLoadError(messageErreur(membershipError))
      setLoading(false)
      return
    }
    if (!membership) {
      setHouseholdId(null)
      setLoading(false)
      return
    }
    const foyer = membership.household_id

    const [membresR, cerclesR, trajetsR, reguliersR, foyerR] =
      await Promise.all([
        supabase
          .from('household_members')
          .select('user_id')
          .eq('household_id', foyer),
        supabase
          .from('hub_members')
          .select('hub_id, hubs(id, name, place_label)')
          .eq('user_id', userId)
          .not('validated_at', 'is', null),
        supabase
          .from('trips')
          .select(
            'id, activity_id, covered_by_trip_id, direction, status, driver_id, scheduled_at, origin_label, destination_label, destination_lat, destination_lng, hub_id, published_to_hub, seats_total, seats_available, meeting_point_id, departure_zone, linked_trip_id, has_children, activities(label), trip_children(child_id)',
          )
          .eq('household_id', foyer)
          .neq('status', 'annule')
          .not('driver_id', 'is', null)
          .gte('scheduled_at', new Date().toISOString())
          .order('scheduled_at')
          .limit(NB_TRAJETS * 3),
        supabase
          .from('regular_trips')
          .select(
            'id, label, weekdays, depart_time, to_zone, to_place_id, from_place_id, seats, to_place:to_place_id (label, lat, lng), from_place:from_place_id (lat, lng)',
          )
          .eq('household_id', foyer)
          .order('depart_time'),
        supabase
          .from('households')
          .select('usual_place:usual_place_id (label, lat, lng)')
          .eq('id', foyer)
          .maybeSingle(),
      ])

    const firstError = membresR.error ?? cerclesR.error ?? trajetsR.error
    if (firstError) {
      setLoadError(messageErreur(firstError))
      setLoading(false)
      return
    }

    const adultes = new Set((membresR.data ?? []).map((m) => m.user_id))
    setHouseholdId(foyer)
    setTrajets(
      (trajetsR.data ?? [])
        .filter((t) => t.driver_id !== null && adultes.has(t.driver_id))
        .slice(0, NB_TRAJETS),
    )
    setCercles((cerclesR.data ?? []).map((m) => m.hubs))
    setReguliers(
      (reguliersR.data ?? []).map((r) => ({
        id: r.id,
        label: r.label,
        weekdays: r.weekdays,
        depart_time: r.depart_time,
        to_zone: r.to_zone,
        to_place_id: r.to_place_id,
        from_place_id: r.from_place_id,
        seats: r.seats,
        to_place: r.to_place ? { label: r.to_place.label } : null,
        from: r.from_place ? point(r.from_place.lat, r.from_place.lng) : null,
        to: r.to_place ? point(r.to_place.lat, r.to_place.lng) : null,
      })),
    )
    const u = foyerR.data?.usual_place
    const up = u ? point(u.lat, u.lng) : null
    setHabituel(u && up ? { label: u.label, p: up } : null)
    await chargerDemandes()
    setLoading(false)
  }, [userId, chargerDemandes])

  useEffect(() => {
    void load()
  }, [load])

  // Coordonnées publiques du lieu choisi dans l'annuaire.
  useEffect(() => {
    if (!vers.placeId) {
      setVersPoint(null)
      return
    }
    void supabase
      .from('places')
      .select('lat, lng')
      .eq('id', vers.placeId)
      .maybeSingle()
      .then(({ data }) => setVersPoint(data ? point(data.lat, data.lng) : null))
  }, [vers.placeId])

  const trajet =
    selection.type === 'trajet'
      ? (trajets.find((t) => t.id === selection.trajetId) ?? null)
      : null
  const regulier =
    selection.type === 'regulier'
      ? (reguliers.find((r) => r.id === selection.regulierId) ?? null)
      : null

  // Heure de départ du conducteur pour la sélection.
  const departIso = useMemo((): string | null => {
    if (selection.type === 'maintenant') return new Date().toISOString()
    if (trajet) return trajet.scheduled_at
    if (regulier) {
      const w = prochaineOccurrence(
        regulier.weekdays,
        regulier.depart_time,
        toBrusselsWallClock(new Date()),
      )
      return w ? fromBrusselsWallClock(w).toISOString() : null
    }
    if (selection.type === 'jour') {
      const w = toBrusselsWallClock(
        new Date(Date.now() + (selection.jour === 'demain' ? 86_400_000 : 0)),
      )
      const [hh, mm] = selection.heure.split(':').map(Number)
      return fromBrusselsWallClock({
        y: w.y,
        m: w.m,
        d: w.d,
        hh,
        mm,
      }).toISOString()
    }
    return null
  }, [selection, trajet, regulier])

  const depart: Point | null = regulier?.from ?? habituel?.p ?? position
  const destination: Point | null =
    versPoint ??
    (trajet ? point(trajet.destination_lat, trajet.destination_lng) : null) ??
    regulier?.to ??
    null

  // Tracés par les rues pour les demandes visibles (8 au plus), relancés
  // quand le départ ou la destination changent. Repli : ligne droite.
  const cleRues = [
    depart ? `${depart.lat},${depart.lng}` : '-',
    destination ? `${destination.lat},${destination.lng}` : '-',
    ...demandes.slice(0, 8).map((d) => {
      const det = details.get(d.need_id)
      return `${d.need_id}:${det?.rdv_lat ?? ''},${det?.rdv_lng ?? ''}`
    }),
  ].join('|')
  useEffect(() => {
    if (!depart || !destination) {
      setRues(new Map())
      return
    }
    const etat = { actif: true }
    void (async () => {
      const suivant = new Map<
        string,
        {
          minutes: number
          km: number
          habituel: Array<[number, number]>
          avec: Array<[number, number]>
          parLesRues: boolean
        }
      >()
      for (const d of demandes.slice(0, 8)) {
        const det = details.get(d.need_id)
        const rdv = det ? point(det.rdv_lat, det.rdv_lng) : null
        if (!rdv) continue
        const r = await calculerDetour(depart, rdv, destination)
        suivant.set(d.need_id, {
          minutes: r.detour.minutes,
          km: r.detour.km,
          habituel: r.habituel.coords,
          avec: r.avecRendezVous.coords,
          parLesRues:
            r.habituel.source === 'rues' && r.avecRendezVous.source === 'rues',
        })
      }
      if (etat.actif) setRues(suivant)
    })()
    return () => {
      etat.actif = false
    }
    // cleRues résume départ, destination et rendez-vous des demandes.
  }, [cleRues])

  const libelleLigne = (() => {
    const versTxt =
      vers.label.trim() ||
      trajet?.activities?.label ||
      trajet?.destination_label ||
      regulier?.to_place?.label ||
      regulier?.to_zone ||
      null
    let quand = 'Je pars maintenant'
    if (trajet) quand = dateComplete(trajet.scheduled_at)
    else if (regulier) quand = regulier.label
    else if (selection.type === 'jour')
      quand = `${selection.jour === 'demain' ? 'Demain' : 'Aujourd’hui'} ${selection.heure.replace(':', ' h ')}`
    return `${quand} · vers ${versTxt ?? '…'}`
  })()

  // Les demandes, chacune avec son macaron, triées : sur le chemin d'abord.
  const visibles = demandes.filter((d) => !ecartees.has(d.need_id))
  const avecMacaron = visibles
    .map((d) => {
      const det = details.get(d.need_id)
      // Trajet régulier : départ le jour même de la demande.
      const leJour = regulier
        ? departRegulierLeJour(
            regulier.weekdays,
            regulier.depart_time,
            d.scheduled_at,
          )
        : null
      const m = macaronConducteur(
        {
          scheduledAt: d.scheduled_at,
          rdv: det ? point(det.rdv_lat, det.rdv_lng) : null,
          childrenCount: d.children_count,
          returnRequested: det?.return_requested ?? false,
        },
        {
          departIso: regulier
            ? leJour
              ? fromBrusselsWallClock(leJour).toISOString()
              : null
            : departIso,
          depart,
          destination,
          places: trajet?.seats_available ?? regulier?.seats ?? null,
          couvreRetour: false,
        },
        (() => {
          const r = rues.get(d.need_id)
          return r?.parLesRues ? r : null
        })(),
      )
      return { d, det, m, leJour }
    })
    .sort((a, b) => b.m.pct - a.m.pct)

  const dansLeMoment = (iso: string) => {
    const quand = new Date(iso).getTime()
    if (!departIso) return true
    return Math.abs(quand - new Date(departIso).getTime()) <= FENETRE_MS
  }
  const surMonChemin = avecMacaron.filter((x) => {
    if (regulier) {
      if (!x.leJour) return false
      const ecart = Math.abs(
        new Date(x.d.scheduled_at).getTime() -
          fromBrusselsWallClock(x.leJour).getTime(),
      )
      return ecart <= FENETRE_MS
    }
    if (!dansLeMoment(x.d.scheduled_at)) return false
    if (trajet && x.d.direction !== trajet.direction) return false
    return true
  })
  const autres = avecMacaron.filter((x) => !surMonChemin.includes(x))

  async function jePeux(needId: string) {
    const { error } = await supabase.rpc('offer_for_need', { p_need: needId })
    // Pas d'état optimiste : on relit toujours la base.
    await chargerDemandes()
    return error ? messageErreur(error) : null
  }

  async function pasCetteFois(needId: string) {
    if (!userId) return
    await supabase
      .from('need_dismissals')
      .insert({ user_id: userId, need_id: needId })
    await chargerDemandes()
  }

  function maPosition() {
    if (!('geolocation' in navigator)) return
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        setPosition({
          lat: Math.round(pos.coords.latitude * 1000) / 1000,
          lng: Math.round(pos.coords.longitude * 1000) / 1000,
        }),
      () => setPosition(null),
      { enableHighAccuracy: false, maximumAge: 300000, timeout: 8000 },
    )
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-gray-500">Chargement…</p>
      </div>
    )
  }

  if (loadError) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-sm island-shell rounded-3xl p-8">
          <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              void load()
            }}
            className="mt-4 w-full btn-ghost px-4 py-2 text-sm"
          >
            Réessayer
          </button>
        </div>
      </main>
    )
  }

  if (!householdId || !userId) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-sm island-shell rounded-3xl p-8">
          <h1 className="display-title text-2xl font-semibold">
            Je peux emmener un enfant
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            Vous devez d’abord créer ou rejoindre un foyer.
          </p>
          <Link
            to="/foyer"
            className="mt-6 block w-full btn-lagoon px-4 py-2.5 text-center text-sm font-semibold"
          >
            Aller à mon foyer
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen px-4 py-8">
      <div className="mx-auto w-full max-w-lg space-y-4">
        <TitreEcran titre="Sur votre chemin" />

        {/* La ligne modifiable : moment + destination. */}
        <button
          type="button"
          onClick={() => setReglage((o) => !o)}
          aria-expanded={reglage}
          className="flex w-full items-center gap-2 rounded-2xl border-[1.5px] border-[var(--forest)] bg-white px-4 py-3 text-left font-semibold text-[var(--forest)]"
        >
          <span className="flex-1">{libelleLigne}</span>
          {reglage ? (
            <ChevronDown aria-hidden className="h-4 w-4 rotate-180" />
          ) : (
            <Pencil aria-hidden className="h-4 w-4" />
          )}
        </button>

        {reglage && (
          <ReglageChemin
            selection={selection}
            trajets={trajets}
            reguliers={reguliers}
            householdId={householdId}
            vers={vers}
            onVers={setVers}
            onSelection={(s) => {
              setSelection(s)
              if (s.type === 'trajet' || s.type === 'regulier')
                setVers({ placeId: null, label: '' })
            }}
            onFermer={() => setReglage(false)}
          />
        )}

        {!depart && (
          <p className="rounded-xl bg-[var(--menthe)] p-3 text-sm text-[var(--forest)]">
            Pour estimer le détour, Mooveee a besoin de votre point de départ :{' '}
            <button
              type="button"
              onClick={maPosition}
              className="inline-flex items-center gap-1 font-semibold underline"
            >
              <LocateFixed aria-hidden className="h-3.5 w-3.5" />
              utiliser ma position pour ce calcul
            </button>{' '}
            (jamais enregistrée), ou choisissez votre point habituel dans{' '}
            <Link to="/foyer" className="font-semibold underline">
              Mon foyer
            </Link>
            .
          </p>
        )}

        {surMonChemin.length > 0 && (
          <SelecteurVue vue={vue} onChange={setVue} />
        )}

        {surMonChemin.length > 0 && vue === 'carte' ? (
          <VueCarteChemin
            items={surMonChemin}
            depart={depart}
            destination={destination}
            rues={rues}
            choisie={choisie}
            onChoisir={setChoisie}
            onJePeux={jePeux}
            onPasCetteFois={pasCetteFois}
          />
        ) : surMonChemin.length > 0 ? (
          <ul className="space-y-3">
            {surMonChemin.map(({ d, det, m }) => (
              <li key={d.need_id}>
                <CarteDemande
                  d={d}
                  det={det}
                  m={m}
                  onJePeux={jePeux}
                  onPasCetteFois={pasCetteFois}
                  onVoirCarte={
                    det && point(det.rdv_lat, det.rdv_lng)
                      ? () => {
                          setChoisie(d.need_id)
                          setVue('carte')
                        }
                      : undefined
                  }
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-gray-600">
            Aucune demande sur ce moment pour l’instant.
          </p>
        )}

        {surMonChemin.length > 0 && (
          <p className="text-xs text-gray-500">{PHRASE_MACARON}</p>
        )}

        {autres.length > 0 && (
          <details className="rounded-2xl border border-[var(--bordure)] bg-[var(--carte)] p-3">
            <summary className="cursor-pointer text-sm font-semibold text-[var(--forest)]">
              Autres demandes du cercle ({autres.length})
            </summary>
            <ul className="mt-3 space-y-3">
              {autres.map(({ d, det, m }) => (
                <li key={d.need_id}>
                  <CarteDemande
                    d={d}
                    det={det}
                    m={m}
                    onJePeux={jePeux}
                    onPasCetteFois={pasCetteFois}
                  />
                </li>
              ))}
            </ul>
          </details>
        )}

        <PlaceVisible
          trajet={trajet}
          cercles={cercles}
          userId={userId}
          householdId={householdId}
          reguliers={reguliers}
          selection={selection}
          vers={vers}
          recharger={load}
          onTrajetPatche={(patch) => {
            if (!trajet) return
            setTrajets((liste) =>
              liste.map((t) => (t.id === trajet.id ? { ...t, ...patch } : t)),
            )
          }}
        />
      </div>
    </main>
  )
}

function ReglageChemin({
  selection,
  trajets,
  reguliers,
  householdId,
  vers,
  onVers,
  onSelection,
  onFermer,
}: {
  selection: Selection
  trajets: Array<Trajet>
  reguliers: Array<Regulier>
  householdId: string
  vers: PlaceValue
  onVers: (v: PlaceValue) => void
  onSelection: (s: Selection) => void
  onFermer: () => void
}) {
  const w = toBrusselsWallClock(new Date(Date.now() + 60 * 60_000))
  const [heure, setHeure] = useState(
    selection.type === 'jour' ? selection.heure : `${p2(w.hh)}:${p2(w.mm)}`,
  )
  const actif = (s: Selection) =>
    s.type === selection.type &&
    (s.type !== 'jour' ||
      (selection.type === 'jour' && s.jour === selection.jour)) &&
    (s.type !== 'trajet' ||
      (selection.type === 'trajet' && s.trajetId === selection.trajetId)) &&
    (s.type !== 'regulier' ||
      (selection.type === 'regulier' && s.regulierId === selection.regulierId))
  const puce = (s: Selection, libelle: string) => (
    <button
      type="button"
      onClick={() => onSelection(s)}
      className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${
        actif(s)
          ? 'bg-[var(--forest)] text-white'
          : 'border border-[var(--bordure)] bg-white text-[var(--forest)]'
      }`}
    >
      {libelle}
    </button>
  )

  return (
    <section className="space-y-3 rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 text-sm text-[var(--forest)]">
      <div>
        <p className="mb-1.5 font-bold">Quand ?</p>
        <div className="flex flex-wrap items-center gap-2">
          {puce({ type: 'maintenant' }, 'Maintenant')}
          {puce({ type: 'jour', jour: 'aujourdhui', heure }, 'Aujourd’hui')}
          {puce({ type: 'jour', jour: 'demain', heure }, 'Demain')}
          {selection.type === 'jour' && (
            <input
              type="time"
              value={heure}
              aria-label="Heure de départ"
              onChange={(e) => {
                setHeure(e.target.value)
                onSelection({ ...selection, heure: e.target.value })
              }}
              className="rounded-xl border border-[var(--bordure)] bg-white px-2.5 py-1.5"
            />
          )}
        </div>
      </div>

      {(trajets.length > 0 || reguliers.length > 0) && (
        <div>
          <p className="mb-1.5 font-bold">Ou un de mes trajets, en un appui</p>
          <div className="flex flex-wrap gap-2">
            {reguliers.map((r) => (
              <span key={r.id}>
                {puce(
                  { type: 'regulier', regulierId: r.id },
                  `${r.label} · ${r.depart_time.slice(0, 5)}`,
                )}
              </span>
            ))}
            {trajets.map((t) => (
              <span key={t.id}>
                {puce(
                  { type: 'trajet', trajetId: t.id },
                  `${dateComplete(t.scheduled_at)} · ${t.activities?.label ?? t.destination_label ?? 'Trajet'}`,
                )}
              </span>
            ))}
          </div>
        </div>
      )}

      {selection.type !== 'trajet' && selection.type !== 'regulier' && (
        <div>
          <p className="mb-1.5 font-bold">Vers…</p>
          <PlaceField
            id="aider-vers"
            householdId={householdId}
            value={vers}
            onChange={onVers}
            placeholder="Un lieu de l’annuaire (école, club, gare…)"
            aide="Facultatif : sert à estimer le détour."
          />
        </div>
      )}

      <button
        type="button"
        onClick={onFermer}
        className="w-full btn-lagoon px-4 py-2.5 font-semibold"
      >
        Voir les demandes
      </button>
    </section>
  )
}

function CarteDemande({
  d,
  det,
  m,
  onJePeux,
  onPasCetteFois,
  onVoirCarte,
}: {
  d: Demande
  det: Details | undefined
  m: MacaronConducteur
  onJePeux: (id: string) => Promise<string | null>
  onPasCetteFois: (id: string) => Promise<void>
  onVoirCarte?: () => void
}) {
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [detail, setDetail] = useState(false)
  const propose = d.my_offer_status === 'propose'
  const horsChemin = m.pct < SEUIL_HORS_CHEMIN
  const rdv = d.meeting_point_label || d.place_label
  const ensemble = det?.trips_together ?? 0

  return (
    <article
      className={`rounded-2xl border-[1.5px] p-3.5 ${
        horsChemin
          ? 'border-[var(--bordure)] bg-gray-50 text-gray-600'
          : 'border-[var(--bordure)] bg-[var(--carte)]'
      }`}
    >
      <button
        type="button"
        onClick={() => setDetail((o) => !o)}
        aria-expanded={detail}
        className="flex w-full items-start gap-3 text-left"
      >
        <AnneauMacaron pct={m.pct} couleur={m.couleur} />
        <span className="min-w-0 flex-1">
          <span className="block font-bold text-[var(--forest)]">
            {dateComplete(d.scheduled_at)}
          </span>
          <span className="block text-sm text-gray-700">
            {[
              d.activity_label,
              d.direction === 'aller' ? 'aller' : 'retour',
              `${d.children_count} enfant${d.children_count > 1 ? 's' : ''}`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          <span className="block text-sm text-gray-700">
            {rdv ? `Rendez-vous : ${rdv}` : 'Rendez-vous à convenir'}
            {d.hub_name ? ` · cercle ${d.hub_name}` : ''}
          </span>
          {horsChemin && (
            <span className="mt-0.5 block text-xs font-semibold">
              Hors de votre chemin
            </span>
          )}
        </span>
      </button>

      {detail && (
        <ul className="mt-2 space-y-0.5 border-t border-[var(--bordure)] pt-2 text-sm text-gray-700">
          <li>
            Détour :{' '}
            {m.detourMin == null
              ? 'inconnu (choisissez où vous allez)'
              : `environ +${m.detourMin} min${m.detourKm != null ? ` · +${String(m.detourKm).replace('.', ',')} km` : ''}`}
          </li>
          <li>
            Horaire :{' '}
            {m.passage
              ? `vous passez vers ${heureCourte(m.passage)}, rendez-vous ${heureCourte(new Date(d.scheduled_at))}`
              : `rendez-vous ${heureCourte(new Date(d.scheduled_at))}`}
          </li>
          <li>
            Places : {d.children_count} enfant
            {d.children_count > 1 ? 's' : ''}
          </li>
          {det?.return_requested && (
            <li>Retour aussi : demandé le même jour</li>
          )}
        </ul>
      )}

      <p className="mt-2 flex flex-wrap gap-1.5 text-xs">
        {d.hub_name && (
          <span className="rounded-full bg-white px-2 py-0.5 text-[var(--forest)]">
            Même cercle : {d.hub_name}
          </span>
        )}
        <span className="rounded-full bg-white px-2 py-0.5 text-[var(--forest)]">
          {ensemble === 0
            ? 'Première fois ensemble'
            : `Déjà ${ensemble} trajet${ensemble > 1 ? 's' : ''} ensemble`}
        </span>
      </p>

      {propose ? (
        <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-[#e3f4e8] p-2.5 text-sm text-[#1d6b3c]">
          <CircleCheck aria-hidden className="mt-0.5 h-4 w-4" />
          Vous avez dit « Je peux l’emmener ». Le parent doit encore accepter :
          rien n’est confirmé.
        </p>
      ) : (
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            disabled={occupe}
            onClick={() => {
              setOccupe(true)
              setErreur(null)
              void onJePeux(d.need_id).then((e) => {
                setErreur(e)
                setOccupe(false)
              })
            }}
            className={`${horsChemin ? 'btn-ghost' : 'btn-lagoon'} px-3.5 py-1.5 text-sm font-semibold disabled:opacity-60`}
          >
            {occupe ? 'Envoi…' : 'Je peux l’emmener'}
          </button>
          <button
            type="button"
            onClick={() => void onPasCetteFois(d.need_id)}
            className="px-2 py-1.5 text-sm text-gray-600 underline"
          >
            Pas cette fois
          </button>
          {onVoirCarte && (
            <button
              type="button"
              onClick={onVoirCarte}
              className="ml-auto px-2 py-1.5 text-sm font-semibold text-[var(--forest)] underline"
            >
              Voir sur la carte
            </button>
          )}
        </div>
      )}
      {erreur && (
        <p role="alert" className="mt-1 text-sm text-red-700">
          {erreur}
        </p>
      )}
    </article>
  )
}

// D1 + G6 : la même liste, en carte. Épingle rouge = demande (grise sous
// 50 %), toucher une épingle ouvre le même panneau que la ligne. Pour la
// demande choisie : trajet habituel en pointillé gris, trajet avec passage
// au rendez-vous en vert. Le départ montré est celui du conducteur
// lui-même (son point habituel, son trajet régulier ou sa position du
// moment) : rien de la famille, seulement son rendez-vous public.
function VueCarteChemin({
  items,
  depart,
  destination,
  rues,
  choisie,
  onChoisir,
  onJePeux,
  onPasCetteFois,
}: {
  items: Array<{
    d: Demande
    det: Details | undefined
    m: MacaronConducteur
  }>
  depart: Point | null
  destination: Point | null
  rues: Map<
    string,
    {
      minutes: number
      km: number
      habituel: Array<[number, number]>
      avec: Array<[number, number]>
      parLesRues: boolean
    }
  >
  choisie: string | null
  onChoisir: (id: string | null) => void
  onJePeux: (id: string) => Promise<string | null>
  onPasCetteFois: (id: string) => Promise<void>
}) {
  const epingles: Array<Epingle> = []
  if (depart)
    epingles.push({
      id: 'depart',
      genre: 'moi',
      libelle: 'Mon départ',
      lat: depart.lat,
      lng: depart.lng,
    })
  if (destination)
    epingles.push({
      id: 'destination',
      genre: 'club',
      libelle: 'Ma destination',
      lat: destination.lat,
      lng: destination.lng,
    })
  for (const { d, det, m } of items) {
    const p = det ? point(det.rdv_lat, det.rdv_lng) : null
    if (!p) continue
    epingles.push({
      id: d.need_id,
      genre: m.pct < SEUIL_HORS_CHEMIN ? 'horsChemin' : 'demande',
      libelle: `${dateComplete(d.scheduled_at)} · ${m.pct} % · rendez-vous ${d.meeting_point_label}`,
      lat: p.lat,
      lng: p.lng,
    })
  }
  const r = choisie ? rues.get(choisie) : undefined
  const traits: Array<Trait> = r
    ? [
        { id: 'habituel', coords: r.habituel, style: 'pointille-gris' },
        { id: 'avec', coords: r.avec, style: 'plein' },
      ]
    : []
  const item = items.find((x) => x.d.need_id === choisie)
  const sansPoint = items.filter(
    (x) => !(x.det && point(x.det.rdv_lat, x.det.rdv_lng)),
  ).length

  return (
    <div className="space-y-3">
      <Carte
        epingles={epingles}
        traits={traits}
        hauteur={320}
        centrerSur={choisie}
        onEpingle={(id) => {
          if (id !== 'depart' && id !== 'destination') onChoisir(id)
        }}
        titre="Demandes sur votre chemin"
      />
      {r && (
        <p className="text-sm text-gray-700">
          Détour {texteDetour({ minutes: r.minutes, km: r.km })}
          {r.parLesRues ? '' : ' (estimation à vol d’oiseau)'}. En pointillé
          gris votre trajet habituel, en vert le trajet avec le passage au
          rendez-vous.
        </p>
      )}
      {item ? (
        <CarteDemande
          d={item.d}
          det={item.det}
          m={item.m}
          onJePeux={onJePeux}
          onPasCetteFois={async (id) => {
            onChoisir(null)
            await onPasCetteFois(id)
          }}
        />
      ) : (
        <p className="text-sm text-gray-600">
          Touchez une épingle rouge pour voir la demande.
          {sansPoint > 0
            ? ` ${sansPoint} demande${sansPoint > 1 ? 's' : ''} sans point sur la carte : voir la liste.`
            : ''}
        </p>
      )}
    </div>
  )
}

function PlaceVisible({
  trajet,
  cercles,
  userId,
  householdId,
  reguliers,
  selection,
  vers,
  recharger,
  onTrajetPatche,
}: {
  trajet: Trajet | null
  cercles: Array<Cercle>
  userId: string
  householdId: string
  reguliers: Array<Regulier>
  selection: Selection
  vers: PlaceValue
  recharger: () => Promise<void>
  onTrajetPatche: (patch: Partial<Trajet>) => void
}) {
  const [ouvert, setOuvert] = useState(false)
  const [publiee, setPubliee] = useState(false)

  if (cercles.length === 0) {
    return (
      <p className="text-sm text-gray-600">
        Pour laisser votre place visible, rejoignez d’abord un cercle.{' '}
        <Link to="/hubs" className="font-semibold underline">
          Mes cercles
        </Link>
      </p>
    )
  }
  if (publiee || (trajet && trajet.published_to_hub && !ouvert)) {
    return (
      <p className="flex items-start gap-1.5 rounded-xl bg-[#e3f4e8] p-2.5 text-sm text-[#1d6b3c]">
        <CircleCheck aria-hidden className="mt-0.5 h-4 w-4" />
        Votre place est visible dans le cercle. Les familles peuvent vous
        demander une place.
      </p>
    )
  }
  if (trajet) {
    return ouvert ? (
      <PublishSection
        trip={trajet}
        myHubs={cercles}
        onPatched={onTrajetPatche}
        onChanged={() => void recharger()}
      />
    ) : (
      <BoutonBas onClick={() => setOuvert(true)}>
        Laisser ma place visible
      </BoutonBas>
    )
  }
  return (
    <>
      <BoutonBas onClick={() => setOuvert(true)}>
        Laisser ma place visible
      </BoutonBas>
      {ouvert && (
        <LaisserMaPlace
          userId={userId}
          householdId={householdId}
          cercles={cercles}
          reguliers={reguliers}
          initial={{
            moment:
              selection.type === 'maintenant'
                ? 'maintenant'
                : selection.type === 'jour'
                  ? selection.jour
                  : selection.type === 'regulier'
                    ? 'autre'
                    : undefined,
            regulierId:
              selection.type === 'regulier' ? selection.regulierId : undefined,
            destination: vers.placeId ? vers : undefined,
          }}
          onCreated={() => {
            setOuvert(false)
            setPubliee(true)
          }}
          onClose={() => setOuvert(false)}
        />
      )}
    </>
  )
}
