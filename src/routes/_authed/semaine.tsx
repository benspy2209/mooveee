import { useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import {
  ArrowRight,
  CalendarClock,
  CalendarPlus,
  FileText,
  Globe2,
  Send,
  ShieldAlert,
  TriangleAlert,
  Users,
} from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import {
  BRUSSELS_TZ,
  DEFAULT_HORIZON_DAYS,
  HOME_LABEL,
  addDays,
  fromBrusselsWallClock,
  generateTripsForHousehold,
  sameCalendarDay,
  toBrusselsWallClock,
  weekdayOf,
} from '@/lib/trips'
import { PlaceField } from '@/components/PlaceField'
import { Accompagnement } from '@/components/Accompagnement'
import {
  BoutonBas,
  BoutonBasLien,
  IconeStatut,
  LigneBouton,
  LigneCarte,
  Pastille,
  TitreEcran,
} from '@/components/ui-mooveee'
import {
  COULEUR_FEU,
  LIBELLE_STATUT,
  feuTrajet,
  statutTrajet,
} from '@/lib/parcours'
import { periodeDe } from '@/lib/vacances'
import { useVacancesFoyerEtat } from '@/components/Vacances'
import {
  BoutonJeConduis,
  CarteReservation,
  GrilleHoraire,
  LegendeFeux,
  bordFeu,
  useDemandesFoyer,
  useReservations,
} from '@/components/CalendrierCouleurs'
import { TrouverQuelquun, useBesoins } from '@/components/TrouverQuelquun'
import { EtiquetteEnfant, PastilleEnfant } from '@/components/CouleurEnfant'
import { couleursEnfants, TEINTE_ENFANT } from '@/lib/couleur-enfant'
import { decaler, grilleMois, plageVue } from '@/lib/calendrier'
import { marquerVisiteVue, visiteDejaVue } from '@/lib/visite'

import type { EtatParcours, Feu, StatutTrajet } from '@/lib/parcours'
import type { Vue } from '@/lib/calendrier'

import type { FormEvent } from 'react'
import type { PlaceValue } from '@/components/PlaceField'
import type { WallClock } from '@/lib/trips'
import type { Database } from '@/types/database'
import { messageErreur } from '@/lib/erreurs'
import { lieuPourLeFoyer, majuscule, pointParDefaut } from '@/lib/rendezvous'
import { BoutonVocal } from '@/components/BoutonVocal'
import { BoutonSemaineRemplie } from '@/components/RecapSemaine'
import { BoutonJeNePeuxPlus } from '@/components/Desistement'
import { PHRASE_MACARON } from '@/lib/macaron'
import { AnneauMacaron } from '@/components/Macaron'
import { CarteJour } from '@/components/CarteJour'
import { InviterRappel } from '@/components/InviterRappel'
import {
  muralBruxelles,
  rouleLe,
  suggestionsSurMonChemin,
} from '@/lib/trajets-reguliers'
import type { Croisement } from '@/lib/trajets-reguliers'
import { useTrajetsReguliers } from '@/components/MesTrajetsReguliers'

type TripStatus = Database['public']['Enums']['trip_status']
type TripDirection = Database['public']['Enums']['trip_direction']

interface ChildOption {
  id: string
  first_name: string
  color: string | null
}

interface Member {
  user_id: string
  users: { first_name: string; last_name: string | null } | null
}

interface Trip {
  id: string
  activity_id: string | null
  covered_by_trip_id?: string | null
  direction: TripDirection
  status: TripStatus
  driver_id: string | null
  scheduled_at: string
  origin_label: string | null
  destination_label: string | null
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

interface HubOption {
  id: string
  name: string
  place_label: string | null
}

// ---------------------------------------------------------------------

const DAY_LABELS = [
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
  'Dimanche',
]

function jourLong(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-BE', {
    timeZone: 'Europe/Brussels',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

function formatTime(w: WallClock): string {
  return `${String(w.hh).padStart(2, '0')}:${String(w.mm).padStart(2, '0')}`
}

function memberName(member: Member): string {
  if (!member.users) return 'Profil non renseigné'
  return `${member.users.first_name}${member.users.last_name ? ` ${member.users.last_name}` : ''}`
}

// Lien depuis l'accueil « piste C » : ouvre directement un trajet, à la
// bonne date. Paramètres facultatifs : sans eux, la page se comporte
// exactement comme avant.
interface SemaineSearch {
  trajet?: string
  jour?: string
}

export const Route = createFileRoute('/_authed/semaine')({
  component: SemainePage,
  validateSearch: (search: Record<string, unknown>): SemaineSearch => ({
    trajet: typeof search.trajet === 'string' ? search.trajet : undefined,
    jour:
      typeof search.jour === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(search.jour)
        ? search.jour
        : undefined,
  }),
})

function SemainePage() {
  const { user, profile } = useAuth()
  const userId = user?.id ?? null

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [householdId, setHouseholdId] = useState<string | null>(null)
  const [childrenList, setChildrenList] = useState<Array<ChildOption>>([])
  const [members, setMembers] = useState<Array<Member>>([])
  const [myHubs, setMyHubs] = useState<Array<HubOption>>([])
  const [trips, setTrips] = useState<Array<Trip>>([])
  // Prochain trajet du foyer, toutes semaines confondues : sert à
  // guider vers la bonne semaine quand la semaine visible est vide.
  const [nextTripAt, setNextTripAt] = useState<string | null>(null)
  // Accompagnement (lib/parcours) : ce que la semaine ne charge pas déjà.
  const [nbHubsEnAttente, setNbHubsEnAttente] = useState(0)
  const [nbActivites, setNbActivites] = useState(0)
  const [nbTrajetsTotal, setNbTrajetsTotal] = useState(0)
  // Demandes encore sans réponse, par trajet : sert à distinguer
  // « aide demandée » de « en attente d'accord » (porteur, 30/10).
  const [demandesParTrajet, setDemandesParTrajet] = useState<
    Map<string, number>
  >(new Map())
  // Vue Jour / Semaine / Mois (porteur, 03/11) et jour d'ancrage, en
  // heure murale bruxelloise. La semaine reste la vue par défaut.
  const today = toBrusselsWallClock(new Date())
  const [vue, setVue] = useState<Vue>('semaine')
  const { jour: jourDemande } = Route.useSearch()
  const [ancre, setAncre] = useState<WallClock>(() => {
    if (!jourDemande) return { ...today, hh: 0, mm: 0 }
    const [y, m, d] = jourDemande.split('-').map(Number)
    return { y, m, d, hh: 0, mm: 0 }
  })
  const plage = plageVue(vue, ancre)
  const weekStart = plage.debut
  const weekEnd = plage.fin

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

    const from = fromBrusselsWallClock(weekStart).toISOString()
    const to = fromBrusselsWallClock(weekEnd).toISOString()

    const [
      childrenResult,
      membersResult,
      hubsResult,
      tripsResult,
      nextTripResult,
      hubsPendingResult,
      activitiesCountResult,
      tripsCountResult,
      demandesParTrajetResult,
    ] = await Promise.all([
      supabase
        .from('children')
        .select('id, first_name, color')
        .eq('household_id', membership.household_id)
        .order('created_at'),
      supabase
        .from('household_members')
        .select('user_id, users(first_name, last_name)')
        .eq('household_id', membership.household_id)
        .order('joined_at'),
      supabase
        .from('hub_members')
        .select('hub_id, hubs(id, name, place_label)')
        .eq('user_id', userId)
        .not('validated_at', 'is', null),
      supabase
        .from('trips')
        .select(
          'id, activity_id, covered_by_trip_id, direction, status, driver_id, scheduled_at, origin_label, destination_label, hub_id, published_to_hub, seats_total, seats_available, meeting_point_id, departure_zone, linked_trip_id, has_children, activities(label), trip_children(child_id)',
        )
        .eq('household_id', membership.household_id)
        .gte('scheduled_at', from)
        .lt('scheduled_at', to)
        .order('scheduled_at'),
      supabase
        .from('trips')
        .select('scheduled_at')
        .eq('household_id', membership.household_id)
        .neq('status', 'annule')
        .gte('scheduled_at', new Date().toISOString())
        .order('scheduled_at')
        .limit(1)
        .maybeSingle(),
      // Comptes pour l'accompagnement : head + count, aucune donnée
      // transférée, donc rien de sensible ne circule pour ça.
      supabase
        .from('hub_members')
        .select('hub_id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .is('validated_at', null),
      supabase
        .from('activities')
        .select('id', { count: 'exact', head: true })
        .eq('household_id', membership.household_id),
      supabase
        .from('trips')
        .select('id', { count: 'exact', head: true })
        .eq('household_id', membership.household_id),
      supabase
        .from('trip_requests')
        .select('trip_id, trips!inner(household_id)')
        .eq('trips.household_id', membership.household_id)
        .eq('status', 'en_attente'),
    ])

    const firstError =
      childrenResult.error ??
      membersResult.error ??
      hubsResult.error ??
      tripsResult.error
    if (
      firstError ||
      !childrenResult.data ||
      !membersResult.data ||
      !hubsResult.data ||
      !tripsResult.data
    ) {
      setLoadError(messageErreur(firstError))
      setLoading(false)
      return
    }

    setHouseholdId(membership.household_id)
    setChildrenList(childrenResult.data)
    setMembers(membersResult.data)
    setMyHubs(hubsResult.data.flatMap((m) => (m.hubs ? [m.hubs] : [])))
    setTrips(tripsResult.data)
    setNextTripAt(nextTripResult.data?.scheduled_at ?? null)
    setNbHubsEnAttente(hubsPendingResult.count ?? 0)
    setNbActivites(activitiesCountResult.count ?? 0)
    setNbTrajetsTotal(tripsCountResult.count ?? 0)
    const parTrajet = new Map<string, number>()
    for (const r of demandesParTrajetResult.data ?? []) {
      parTrajet.set(r.trip_id, (parTrajet.get(r.trip_id) ?? 0) + 1)
    }
    setDemandesParTrajet(parTrajet)
    setLoading(false)
    // weekStart et weekEnd dérivent de vue et ancre.
  }, [userId, vue, ancre.y, ancre.m, ancre.d])

  useEffect(() => {
    void load()
  }, [load])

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

  if (!householdId) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-sm island-shell rounded-3xl p-8">
          <h1 className="display-title text-2xl font-semibold">
            Le calendrier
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

  // Saute à la période (calendrier bruxellois) où tombe la date visée.
  function goToWeekOf(iso: string) {
    const target = toBrusselsWallClock(new Date(iso))
    setLoading(true)
    setAncre({ ...target, hh: 0, mm: 0 })
  }

  // L'accompagnement se déduit de la base, jamais d'un état mémorisé :
  // le parent qui revient retrouve son étape sans qu'on ait eu à la
  // stocker (voir lib/parcours).
  const etatParcours: EtatParcours = {
    aProfil: Boolean(profile),
    aFoyer: Boolean(householdId),
    nbEnfants: childrenList.length,
    nbHubsValides: myHubs.length,
    nbHubsEnAttente,
    nbActivites,
    nbTrajets: nbTrajetsTotal,
  }

  return (
    <WeekScreen
      userId={userId}
      householdId={householdId}
      etatParcours={etatParcours}
      demandesParTrajet={demandesParTrajet}
      childrenList={childrenList}
      members={members}
      myHubs={myHubs}
      trips={trips}
      nextTripAt={nextTripAt}
      onGoToNextTrip={() => {
        if (nextTripAt) goToWeekOf(nextTripAt)
      }}
      weekStart={weekStart}
      vue={vue}
      jours={plage.jours}
      onChangeVue={(v) => {
        setLoading(true)
        setVue(v)
      }}
      onOuvrirJour={(jour) => {
        setLoading(true)
        setVue('jour')
        setAncre(jour)
      }}
      onAujourdhui={() => {
        setLoading(true)
        setAncre({ ...today, hh: 0, mm: 0 })
      }}
      onPreviousWeek={() => {
        setLoading(true)
        setAncre((a) => decaler(vue, a, -1))
      }}
      onNextWeek={() => {
        setLoading(true)
        setAncre((a) => decaler(vue, a, 1))
      }}
      onChanged={() => void load()}
      onTripPatched={(tripId, patch) =>
        setTrips((current) =>
          current.map((t) => (t.id === tripId ? { ...t, ...patch } : t)),
        )
      }
    />
  )
}

// Retour du 30/12 (E2) : dans la grille, mes trajets réguliers (privés,
// bleu pointillé) à côté de ceux des enfants, et les demandes d'un cercle
// qui tombent sur un de mes trajets (rouge pointillé), avec une suggestion
// jaune sous la grille. Jamais le prénom d'un enfant d'une autre famille :
// needs_for_me ne renvoie que le nombre d'enfants. « Pas cette fois » ne
// prévient personne (mémoire locale) ; « Je peux l'emmener » propose,
// n'assigne rien (offer_for_need, interdit 4).
type DemandePourMoi =
  Database['public']['Functions']['needs_for_me']['Returns'][0]

const CLE_PAS_CETTE_FOIS = 'mooveee-pas-cette-fois'

function lirePasCetteFois(): Set<string> {
  try {
    return new Set(
      JSON.parse(
        localStorage.getItem(CLE_PAS_CETTE_FOIS) ?? '[]',
      ) as Array<string>,
    )
  } catch {
    return new Set()
  }
}

function useDemandesPourMoi(actif: boolean, cle: number) {
  const [liste, setListe] = useState<Array<DemandePourMoi>>([])
  useEffect(() => {
    if (!actif) return
    let vivant = true
    void supabase.rpc('needs_for_me').then(({ data }) => {
      if (vivant) setListe(data ?? [])
    })
    return () => {
      vivant = false
    }
  }, [actif, cle])
  return liste
}

function heureFr(iso: string): string {
  const w = toBrusselsWallClock(new Date(iso))
  return `${w.hh} h ${String(w.mm).padStart(2, '0')}`
}

function SuggestionChemin({
  c,
  onFait,
  onPasCetteFois,
}: {
  c: Croisement<DemandePourMoi>
  onFait: () => void
  onPasCetteFois: () => void
}) {
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [propose, setPropose] = useState(false)
  const d = c.demande
  async function proposer() {
    setOccupe(true)
    setErreur(null)
    const { error } = await supabase.rpc('offer_for_need', {
      p_need: d.need_id,
    })
    setOccupe(false)
    if (error) return setErreur(messageErreur(error))
    setPropose(true)
    onFait()
  }
  return (
    <li
      id={`suggestion-${d.need_id}`}
      className="rounded-2xl border-[1.5px] border-[#f2d675] bg-[#fff8dc] p-3 text-sm text-[#5c4a0c]"
    >
      <div className="flex items-start gap-3">
        <AnneauMacaron
          pct={c.macaron.pct}
          couleur={c.macaron.couleur}
          taille={48}
        />
        <div className="min-w-0 flex-1">
          <p className="font-bold first-letter:uppercase">
            {jourLong(d.scheduled_at)}, vous passez par là
          </p>
          <p>
            {d.children_count} enfant{d.children_count > 1 ? 's' : ''} du cercle{' '}
            {d.hub_name} · {heureFr(d.scheduled_at)} · {d.activity_label}
            {d.meeting_point_label
              ? ` · rendez-vous ${d.meeting_point_label}`
              : ''}
          </p>
          <p className="mt-0.5 text-xs">
            Votre trajet « {c.trajet.label} » part à{' '}
            {c.trajet.depart_time.slice(0, 5).replace(':', ' h ')} · écart
            d’environ {Math.abs(c.ecartMin)} min · détour à confirmer
          </p>
        </div>
      </div>
      {propose ? (
        <p className="mt-2 font-semibold">
          C’est proposé. Rien n’est confirmé tant que la famille n’a pas
          accepté.
        </p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={occupe}
            onClick={() => void proposer()}
            className="btn-lagoon px-3.5 py-1.5 text-sm font-semibold"
          >
            {occupe ? 'Un instant…' : 'Je peux l’emmener'}
          </button>
          <button
            type="button"
            onClick={onPasCetteFois}
            className="btn-ghost px-3.5 py-1.5 text-sm"
          >
            Pas cette fois
          </button>
        </div>
      )}
      {erreur && (
        <p role="alert" className="mt-1 text-xs text-red-700">
          {erreur}
        </p>
      )}
      <p className="mt-1.5 text-[11px] text-[#7a6420]">{PHRASE_MACARON}</p>
    </li>
  )
}

// B5 (retour du 30/12) : regroupe les trajets d'un jour par activité et
// par enfant, aller avant retour. Un trajet sans activité reste seul.
const ORDRE_FEU: Record<Feu, number> = {
  rouge: 0,
  orange: 1,
  vert: 2,
  vacances: 3,
  gris: 4,
}

function groupesDuJour(dayTrips: Array<Trip>): Array<Array<Trip>> {
  const groupes = new Map<string, Array<Trip>>()
  for (const t of dayTrips) {
    const cle = t.activity_id
      ? `${t.activity_id}|${t.trip_children[0]?.child_id ?? ''}`
      : t.id
    const g = groupes.get(cle)
    if (g) g.push(t)
    else groupes.set(cle, [t])
  }
  return Array.from(groupes.values()).map((g) =>
    g.sort((a, b) =>
      a.direction === b.direction
        ? a.scheduled_at.localeCompare(b.scheduled_at)
        : a.direction === 'aller'
          ? -1
          : 1,
    ),
  )
}

// Pastille d'état du trajet. Chaque couleur porte son libellé : la
// couleur seule ne doit jamais être la seule information (porteur,
// 30/10, et accessibilité).
// Une seule échelle de couleurs pour les états (topo du 28/12, point 1) :
// la pastille reprend la couleur du feu de la légende.
const COULEUR_STATUT = (statut: StatutTrajet) => COULEUR_FEU[feuTrajet(statut)]

function StatutPastille({ statut }: { statut: StatutTrajet }) {
  const couleur = COULEUR_STATUT(statut)
  return (
    <span
      className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
      style={{ background: couleur.fond, color: couleur.texte }}
    >
      {LIBELLE_STATUT[statut]}
    </span>
  )
}

// Proposition de la visite de découverte, une seule fois par navigateur.
// Lue après montage : localStorage n'existe pas au prérendu. Document
// unique (D) : plus proposée à un foyer qui a déjà des trajets, ni après
// avoir ouvert la visite.
function InvitationVisite({ dejaActif }: { dejaActif: boolean }) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (dejaActif) marquerVisiteVue()
    setVisible(!dejaActif && !visiteDejaVue())
  }, [dejaActif])
  if (!visible) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900">
      <p>Première visite ? Découvrez Mooveee en huit écrans.</p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            marquerVisiteVue()
            setVisible(false)
          }}
          className="btn-ghost px-3 py-1.5 text-sm"
        >
          Plus tard
        </button>
        <Link
          to="/decouvrir"
          onClick={() => marquerVisiteVue()}
          className="btn-lagoon px-3.5 py-1.5 text-sm font-semibold"
        >
          Faire la visite
        </Link>
      </div>
    </div>
  )
}

// Vue Mois : une case par jour, le nombre de trajets et une pastille par
// statut présent ce jour-là. Toucher un jour ouvre la vue Jour. Aucune
// donnée nouvelle : la grille relit les trajets déjà chargés pour le mois.
function MoisGrille({
  ancre,
  trips,
  aujourdhui,
  statutDe,
  onOuvrirJour,
}: {
  ancre: WallClock
  trips: Array<Trip>
  aujourdhui: WallClock
  statutDe: (trip: Trip) => StatutTrajet
  onOuvrirJour: (jour: WallClock) => void
}) {
  const cases = grilleMois(ancre)
  return (
    <div className="mt-5">
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-gray-500">
        {DAY_LABELS.map((l) => (
          <span key={l} aria-hidden>
            {l.slice(0, 3)}
          </span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cases.map(({ jour, dansLeMois }) => {
          const duJour = trips.filter((t) =>
            sameCalendarDay(
              toBrusselsWallClock(new Date(t.scheduled_at)),
              jour,
            ),
          )
          const statuts = Array.from(
            new Set(duJour.filter((t) => t.status !== 'annule').map(statutDe)),
          )
          const estAujourdhui = sameCalendarDay(jour, aujourdhui)
          const libelle = `${jour.d}/${jour.m} : ${
            duJour.length === 0
              ? 'aucun trajet'
              : `${duJour.length} trajet${duJour.length > 1 ? 's' : ''}`
          }${statuts.length ? ` (${statuts.map((st) => LIBELLE_STATUT[st]).join(', ')})` : ''}`
          if (!dansLeMois) {
            return <span key={`${jour.m}-${jour.d}`} aria-hidden />
          }
          return (
            <button
              key={`${jour.m}-${jour.d}`}
              type="button"
              onClick={() => onOuvrirJour(jour)}
              aria-label={libelle}
              className="island-shell flex min-h-16 flex-col items-start rounded-xl p-1.5 text-left"
              style={
                estAujourdhui
                  ? { borderColor: 'var(--lagoon-deep)' }
                  : undefined
              }
            >
              <span
                className={`text-sm tabular-nums ${estAujourdhui ? 'font-bold' : 'font-medium'}`}
              >
                {jour.d}
              </span>
              {duJour.length > 0 && (
                <>
                  <span className="mt-auto text-[11px] text-gray-600">
                    {duJour.length} trajet{duJour.length > 1 ? 's' : ''}
                  </span>
                  <span className="mt-0.5 flex flex-wrap gap-0.5" aria-hidden>
                    {statuts.map((st) => (
                      <span
                        key={st}
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ background: COULEUR_STATUT(st).bord }}
                      />
                    ))}
                  </span>
                </>
              )}
            </button>
          )
        })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-3 text-xs text-gray-600">
        {(Object.keys(LIBELLE_STATUT) as Array<StatutTrajet>)
          .filter((st) => st !== 'annule')
          .map((st) => (
            <li key={st} className="flex items-center gap-1">
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: COULEUR_STATUT(st).bord }}
                aria-hidden
              />
              {LIBELLE_STATUT[st]}
            </li>
          ))}
      </ul>
    </div>
  )
}

function WeekScreen({
  userId,
  householdId,
  etatParcours,
  demandesParTrajet,
  childrenList,
  members,
  myHubs,
  trips,
  nextTripAt,
  onGoToNextTrip,
  weekStart,
  vue,
  jours,
  onChangeVue,
  onOuvrirJour,
  onAujourdhui,
  onPreviousWeek,
  onNextWeek,
  onChanged,
  onTripPatched,
}: {
  userId: string | null
  householdId: string
  etatParcours: EtatParcours
  demandesParTrajet: Map<string, number>
  childrenList: Array<ChildOption>
  members: Array<Member>
  myHubs: Array<HubOption>
  trips: Array<Trip>
  nextTripAt: string | null
  onGoToNextTrip: () => void
  weekStart: WallClock
  vue: Vue
  jours: Array<WallClock>
  onChangeVue: (vue: Vue) => void
  onOuvrirJour: (jour: WallClock) => void
  onAujourdhui: () => void
  onPreviousWeek: () => void
  onNextWeek: () => void
  onChanged: () => void
  onTripPatched: (tripId: string, patch: Partial<Trip>) => void
}) {
  const { trajet: trajetDemande } = Route.useSearch()
  const [selectedTripId, setSelectedTripId] = useState<string | null>(
    trajetDemande ?? null,
  )
  const [showPassage, setShowPassage] = useState(false)
  // Lot 11 : deuxième vue de la semaine, en grille horaire.
  const [grille, setGrille] = useState(false)
  // C5 (retour du 30/12) : troisième vue « Carte » de la journée.
  const [carteActive, setCarteActive] = useState(false)
  const [jourCarte, setJourCarte] = useState<number | null>(null)
  // Retour du 30/12 (E2) : interrupteurs Enfants / Mes trajets.
  const [voirEnfants, setVoirEnfants] = useState(true)
  const [voirMesTrajets, setVoirMesTrajets] = useState(true)
  const cleChemin = 0
  const [pasCetteFois, setPasCetteFois] = useState<Set<string>>(() =>
    typeof window === 'undefined' ? new Set() : lirePasCetteFois(),
  )
  const { trajets: trajetsReguliers } = useTrajetsReguliers(householdId)
  const demandesPourMoi = useDemandesPourMoi(
    vue === 'semaine' && trajetsReguliers.length > 0,
    cleChemin,
  )

  // Tests du 25/12 : plus de bouton « Générer les trajets » ni de choix
  // d'horizon. Les trajets se créent à l'enregistrement d'une activité ;
  // ici, une fois par jour et par foyer, on prolonge l'horizon de 3 mois
  // en silence. Idempotent (ON CONFLICT DO NOTHING) : rien n'est écrasé.
  const nbActivites = etatParcours.nbActivites
  useEffect(() => {
    if (nbActivites === 0) return
    const cle = `mooveee-generation-${householdId}`
    const jour = new Date().toISOString().slice(0, 10)
    if (localStorage.getItem(cle) === jour) return
    localStorage.setItem(cle, jour)
    void generateTripsForHousehold(householdId, DEFAULT_HORIZON_DAYS)
      .then(({ insertedCount }) => {
        if (insertedCount > 0) onChanged()
      })
      .catch(() => localStorage.removeItem(cle))
  }, [householdId, nbActivites, onChanged])

  const childName = new Map(childrenList.map((c) => [c.id, c.first_name]))
  // Une couleur par enfant, la même partout (lib/couleur-enfant, 0071).
  const couleurs = couleursEnfants(childrenList)
  const teinteDe = (id: string | undefined) => {
    const c = id ? couleurs.get(id) : undefined
    return c ? TEINTE_ENFANT[c] : undefined
  }
  const selectedTrip = trips.find((t) => t.id === selectedTripId) ?? null

  const weekStartDate = fromBrusselsWallClock({ ...weekStart, hh: 12 })
  const weekEndDate = fromBrusselsWallClock({
    ...jours[jours.length - 1],
    hh: 12,
  })
  const rangeLabel =
    vue === 'jour'
      ? weekStartDate.toLocaleDateString('fr-BE', {
          timeZone: BRUSSELS_TZ,
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
      : vue === 'mois'
        ? weekStartDate.toLocaleDateString('fr-BE', {
            timeZone: BRUSSELS_TZ,
            month: 'long',
            year: 'numeric',
          })
        : `${weekStartDate.toLocaleDateString('fr-BE', {
            timeZone: BRUSSELS_TZ,
            day: 'numeric',
            month: 'long',
          })} – ${weekEndDate.toLocaleDateString('fr-BE', {
            timeZone: BRUSSELS_TZ,
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}`
  const uniteLabel =
    vue === 'jour' ? 'Jour' : vue === 'mois' ? 'Mois' : 'Semaine'
  const aujourdhui = toBrusselsWallClock(new Date())

  // Trajets groupés par jour calendaire bruxellois.
  const dayColumns = jours.map((day) => {
    const dayTrips = trips.filter((t) =>
      sameCalendarDay(toBrusselsWallClock(new Date(t.scheduled_at)), day),
    )
    return { day, dayTrips }
  })
  const debutPlage = fromBrusselsWallClock({ ...jours[0], hh: 0, mm: 0 })
  const finPlage = fromBrusselsWallClock({
    ...addDays(jours[jours.length - 1], 1),
    hh: 0,
    mm: 0,
  })
  // La clé change aussi quand un trajet passe « couvert par un autre »
  // (Trouver quelqu'un, 0070) : le prénom du conducteur s'affiche aussitôt.
  const reservations = useReservations(
    debutPlage,
    finPlage,
    trips.length +
      trips.filter((t) => t.covered_by_trip_id).length * 1000 +
      trips.filter((t) => t.status === 'couvert').length * 1000000,
  )
  const [cleDemandes, setCleDemandes] = useState(0)
  const demandesFoyer = useDemandesFoyer(
    trips.map((t) => t.id),
    cleDemandes,
  )
  const besoins = useBesoins(
    trips.map((t) => t.id),
    cleDemandes,
  )
  // Un trajet couvert par un conducteur d'un cercle (0070) affiche son
  // prénom ; la carte « Place réservée » correspondante n'est pas répétée.
  const resaParTrajet = new Map(reservations.map((r) => [r.trip_id, r]))
  const trajetsCouvrants = new Set(
    trips.map((t) => t.covered_by_trip_id).filter((x): x is string => !!x),
  )
  const estAdulteDuFoyer =
    userId !== null && members.some((m) => m.user_id === userId)
  // Parcours simplifié du 29/12 : sans les vacances chargées, un trajet
  // de vacances s'afficherait « À organiser » un instant. On attend.
  const { periodes: vacances, pret: vacancesPretes } =
    useVacancesFoyerEtat(householdId)
  const statutDe = (trip: Trip) =>
    statutTrajet({
      annule: trip.status === 'annule',
      conducteurId: trip.driver_id,
      mesUserIds: members.map((m) => m.user_id),
      publieAuHub: trip.published_to_hub,
      demandesEnAttente: demandesParTrajet.get(trip.id) ?? 0,
      scheduledAt: trip.scheduled_at,
      couvertParAutre: !!trip.covered_by_trip_id,
      besoin: ((b) => (b === 'recherche' || b === 'trouve' ? b : null))(
        besoins.get(trip.id),
      ),
      enVacances:
        trip.activity_id !== null &&
        periodeDe(trip.scheduled_at, vacances) !== null,
    })

  // Texte du conducteur d'une case « Emmène / Ramène » (B5). Un trajet
  // couvert par un autre foyer (0070) garde « Steftest conduit · cercle ».
  const conducteurDe = (trip: Trip): string => {
    if (trip.status === 'annule') return 'Annulé'
    const driver = members.find((m) => m.user_id === trip.driver_id)
    if (driver) return driver.users?.first_name ?? 'Conducteur'
    if (trip.covered_by_trip_id) {
      const r = resaParTrajet.get(trip.covered_by_trip_id)
      return `${r?.driver_first_name ?? 'Un parent'} conduit${r?.hub_name ? ` · ${r.hub_name}` : ''}`
    }
    return 'Qui ?'
  }

  const debutSemaine = fromBrusselsWallClock({ ...jours[0], hh: 0, mm: 0 })
  const finSemaine = fromBrusselsWallClock({
    ...addDays(jours[jours.length - 1], 1),
    hh: 0,
    mm: 0,
  })
  const croisements = suggestionsSurMonChemin(
    trajetsReguliers,
    demandesPourMoi.filter((d) => {
      const t = new Date(d.scheduled_at)
      return (
        d.need_status === 'recherche' &&
        !d.my_offer_status &&
        t >= debutSemaine &&
        t < finSemaine &&
        t > new Date()
      )
    }),
  ).filter((c) => !pasCetteFois.has(c.demande.need_id))
  const casesMesTrajets = jours.flatMap((jour) => {
    const date = `${jour.y}-${String(jour.m).padStart(2, '0')}-${String(jour.d).padStart(2, '0')}`
    const midi = fromBrusselsWallClock({ ...jour, hh: 12, mm: 0 })
    const m = muralBruxelles(midi.toISOString())
    return trajetsReguliers
      .filter((t) => rouleLe(t, m))
      .map((t) => {
        const [hh, mm] = t.depart_time.split(':').map(Number)
        return {
          id: `regulier-${t.id}-${date}`,
          scheduled_at: fromBrusselsWallClock({
            ...jour,
            hh,
            mm,
          }).toISOString(),
          titre: `${t.label} · vers ${t.to_place_label ?? t.to_zone ?? ''}`,
          feu: 'gris' as const,
          genre: 'regulier' as const,
        }
      })
  })
  const casesDemandes = croisements.map((c) => ({
    id: `demande-${c.demande.need_id}`,
    scheduled_at: c.demande.scheduled_at,
    titre: `${c.demande.children_count} enfant${c.demande.children_count > 1 ? 's' : ''} du cercle · cherche un trajet`,
    feu: 'rouge' as const,
    genre: 'demande' as const,
  }))

  if (!vacancesPretes) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-gray-500">Chargement…</p>
      </div>
    )
  }

  return (
    <main className="min-h-screen px-4 py-6">
      <div className="mx-auto w-full max-w-5xl space-y-5">
        <InvitationVisite dejaActif={trips.length > 0} />
        {/* Tests du 26/12 : le calendrier ne répète plus le bloc de
            l'accueil. Seul le guide de configuration reste, tant qu'elle
            n'est pas finie. */}
        <Accompagnement etat={etatParcours} />

        <div className="space-y-4">
          <TitreEcran
            titre="Calendrier du foyer"
            sousTitre={
              <span className="first-letter:uppercase">{rangeLabel}</span>
            }
            action={<BoutonVocal />}
          />
          <div
            role="group"
            aria-label="Affichage du calendrier"
            className="flex gap-1 rounded-full border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-1"
          >
            {(['jour', 'semaine', 'mois'] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={vue === v}
                onClick={() => onChangeVue(v)}
                className={`flex-1 rounded-full px-3.5 py-1.5 text-sm ${
                  vue === v
                    ? 'btn-lagoon font-semibold'
                    : 'font-medium text-[var(--forest)]'
                }`}
              >
                {v === 'jour' ? 'Jour' : v === 'semaine' ? 'Semaine' : 'Mois'}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onPreviousWeek}
                aria-label={`${uniteLabel} précédent${vue === 'semaine' ? 'e' : ''}`}
                className="btn-ghost px-3.5 py-1.5 text-sm"
              >
                ←
              </button>
              <button
                type="button"
                onClick={onAujourdhui}
                className="btn-ghost px-3.5 py-1.5 text-sm"
              >
                Aujourd’hui
              </button>
              <button
                type="button"
                onClick={onNextWeek}
                aria-label={`${uniteLabel} suivant${vue === 'semaine' ? 'e' : ''}`}
                className="btn-ghost px-3.5 py-1.5 text-sm"
              >
                →
              </button>
            </div>
            {vue !== 'mois' && (
              <div
                role="group"
                aria-label="Présentation"
                className="flex gap-1 rounded-full border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-1"
              >
                {(vue === 'semaine'
                  ? (['liste', 'grille', 'carte'] as const)
                  : (['liste', 'carte'] as const)
                ).map((m) => {
                  const actif = carteActive
                    ? m === 'carte'
                    : grille && vue === 'semaine'
                      ? m === 'grille'
                      : m === 'liste'
                  return (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={actif}
                      onClick={() => {
                        setCarteActive(m === 'carte')
                        if (m !== 'carte') setGrille(m === 'grille')
                      }}
                      className={`rounded-full px-3 py-1 text-sm ${
                        actif
                          ? 'btn-lagoon font-semibold'
                          : 'font-medium text-[var(--forest)]'
                      }`}
                    >
                      {m === 'liste'
                        ? 'Liste'
                        : m === 'grille'
                          ? 'Grille'
                          : 'Carte'}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
          <LegendeFeux />
          {/* G5 : une case « Qui ? » encore vide, sans recherche lancée →
              proposer d'inviter des parents (au plus une fois par semaine). */}
          {vue !== 'mois' &&
            trips.some(
              (t) =>
                t.activity_id !== null &&
                new Date(t.scheduled_at) > new Date() &&
                conducteurDe(t) === 'Qui ?' &&
                !besoins.get(t.id) &&
                statutDe(t) !== 'vacances',
            ) && (
              <InviterRappel texte="Une case « Qui ? » reste vide. Personne du cercle ne fait ce trajet ? Inviter les parents du club ou de l’école ?" />
            )}
          {vue === 'semaine' && userId && (
            <BoutonSemaineRemplie
              aOrganiser={
                dayColumns
                  .flatMap((c) => c.dayTrips)
                  .filter((t) => statutDe(t) === 'a_organiser').length
              }
              householdId={householdId}
              userId={userId}
              weekStart={`${weekStart.y}-${String(weekStart.m).padStart(2, '0')}-${String(weekStart.d).padStart(2, '0')}`}
            />
          )}

          {/* Semaine visible vide alors que des trajets existent plus
              loin : guider vers la bonne semaine plutôt que laisser une
              grille muette. */}
          {trips.length === 0 && nextTripAt && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[var(--menthe)] p-3 text-sm text-[var(--forest)]">
              <p>
                Aucun trajet sur cette période. Vos prochains trajets commencent
                le{' '}
                {new Date(nextTripAt).toLocaleDateString('fr-BE', {
                  timeZone: BRUSSELS_TZ,
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
                .
              </p>
              <button
                type="button"
                onClick={onGoToNextTrip}
                className="btn-lagoon px-3.5 py-1.5 text-sm font-semibold"
              >
                {vue === 'jour'
                  ? 'Afficher ce jour-là'
                  : vue === 'mois'
                    ? 'Afficher ce mois-là'
                    : 'Afficher cette semaine-là'}
              </button>
            </div>
          )}

          {/* Aucun trajet nulle part : expliquer quoi faire. */}
          {trips.length === 0 && !nextTripAt && (
            <div className="rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 text-sm text-gray-700">
              <p className="font-bold text-[var(--forest)]">
                Aucun trajet pour le moment.
              </p>
              <p className="mt-1">
                Créez une activité pour un enfant : ses trajets aller-retour
                apparaîtront ici automatiquement, jusqu’à trois mois à l’avance.
              </p>
              <Link
                to="/activites"
                className="mt-2 inline-block btn-lagoon px-3.5 py-1.5 text-sm font-semibold"
              >
                Créer une activité
              </Link>
            </div>
          )}

          {childrenList.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-[var(--bordure)] pt-3">
              <span className="text-xs font-semibold text-gray-600">
                Enfants
              </span>
              {childrenList.map((child) => {
                const teinte = teinteDe(child.id)
                return teinte ? (
                  <EtiquetteEnfant
                    key={child.id}
                    prenom={child.first_name}
                    teinte={teinte}
                  />
                ) : null
              })}
            </div>
          )}

          {/* Timeline façon covoiturage : trajets groupés par jour, fil
              origine→destination, heure en évidence. La grille horaire a
              été retirée (design étape 3, réf. BlaBlaCar). */}
          {vue === 'mois' && (
            <MoisGrille
              ancre={weekStart}
              trips={trips}
              aujourdhui={aujourdhui}
              statutDe={statutDe}
              onOuvrirJour={onOuvrirJour}
            />
          )}

          {carteActive &&
            vue !== 'mois' &&
            (() => {
              const idxAujourdhui = dayColumns.findIndex((c) =>
                sameCalendarDay(c.day, aujourdhui),
              )
              const idx =
                jourCarte != null && jourCarte < dayColumns.length
                  ? jourCarte
                  : idxAujourdhui >= 0
                    ? idxAujourdhui
                    : Math.max(
                        0,
                        dayColumns.findIndex((c) => c.dayTrips.length > 0),
                      )
              const col = dayColumns.at(idx)
              if (!col) return null
              const jsJour = new Date(
                Date.UTC(col.day.y, col.day.m - 1, col.day.d),
              ).getUTCDay()
              return (
                <section aria-label="Carte de la journée" className="space-y-3">
                  {dayColumns.length > 1 && (
                    <div className="flex flex-wrap gap-1.5">
                      {dayColumns.map((c, i) => (
                        <button
                          key={i}
                          type="button"
                          aria-pressed={i === idx}
                          onClick={() => setJourCarte(i)}
                          className={`rounded-full px-3 py-1 text-xs first-letter:uppercase ${
                            i === idx ? 'btn-lagoon font-semibold' : 'btn-ghost'
                          }`}
                        >
                          {fromBrusselsWallClock({
                            ...c.day,
                            hh: 12,
                            mm: 0,
                          }).toLocaleDateString('fr-BE', {
                            weekday: 'short',
                            day: 'numeric',
                            timeZone: 'Europe/Brussels',
                          })}
                        </button>
                      ))}
                    </div>
                  )}
                  <CarteJour
                    householdId={householdId}
                    isoJour={jsJour === 0 ? 7 : jsJour}
                    trajets={col.dayTrips
                      .filter((t) => t.status !== 'annule')
                      .map((t) => ({
                        id: t.id,
                        ficheId: t.covered_by_trip_id ?? t.id,
                        titre: `${t.activities?.label ?? 'Trajet'} · ${t.direction}`,
                        heure: formatTime(
                          toBrusselsWallClock(new Date(t.scheduled_at)),
                        ),
                        conducteur: conducteurDe(t),
                        couleur: teinteDe(t.trip_children[0]?.child_id)?.fort,
                      }))}
                  />
                </section>
              )
            })()}

          {vue === 'semaine' && grille && !carteActive && (
            <>
              <div
                role="group"
                aria-label="Ce que montre la grille"
                className="flex flex-wrap items-center gap-2 text-sm"
              >
                <button
                  type="button"
                  aria-pressed={voirEnfants}
                  onClick={() => setVoirEnfants((v) => !v)}
                  className={`rounded-full px-3.5 py-1.5 ${voirEnfants ? 'btn-lagoon font-semibold' : 'btn-ghost'}`}
                >
                  Enfants
                </button>
                <button
                  type="button"
                  aria-pressed={voirMesTrajets}
                  onClick={() => setVoirMesTrajets((v) => !v)}
                  className={`rounded-full px-3.5 py-1.5 ${voirMesTrajets ? 'btn-lagoon font-semibold' : 'btn-ghost'}`}
                >
                  Mes trajets
                </button>
                <Link
                  to="/foyer"
                  hash="mes-trajets"
                  className="text-sm font-semibold text-[var(--forest)] underline"
                >
                  {trajetsReguliers.length > 0
                    ? 'Modifier mes trajets'
                    : 'Ajouter mes trajets réguliers'}
                </Link>
              </div>
              <GrilleHoraire
                jours={jours}
                cases={[
                  ...(voirEnfants
                    ? [
                        ...trips.map((t) => ({
                          id: t.id,
                          scheduled_at: t.scheduled_at,
                          titre: `${t.activities?.label ?? 'Trajet'} ${t.direction === 'aller' ? '→' : '←'}`,
                          feu: feuTrajet(statutDe(t)),
                          enfant: teinteDe(t.trip_children[0]?.child_id),
                        })),
                        ...reservations.map((r) => ({
                          id: r.trip_id,
                          scheduled_at: r.scheduled_at,
                          titre: `${childName.get(r.child_id) ?? 'Enfant'} · ${r.driver_first_name ?? ''}`,
                          feu: 'vert' as const,
                          enfant: teinteDe(r.child_id),
                        })),
                      ]
                    : []),
                  ...(voirMesTrajets
                    ? [...casesMesTrajets, ...casesDemandes]
                    : []),
                ]}
                onOuvrir={(id) => {
                  if (id.startsWith('regulier-')) {
                    window.location.assign('/foyer#mes-trajets')
                  } else if (id.startsWith('demande-')) {
                    document
                      .getElementById(
                        `suggestion-${id.slice('demande-'.length)}`,
                      )
                      ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                  } else if (trips.some((t) => t.id === id))
                    setSelectedTripId(id)
                  else window.location.assign(`/trajet/${id}`)
                }}
              />
            </>
          )}

          {vue === 'semaine' && voirMesTrajets && croisements.length > 0 && (
            <section aria-label="Sur votre chemin cette semaine">
              <p className="island-kicker">Sur votre chemin cette semaine</p>
              <ul className="mt-2 space-y-2">
                {croisements.map((c) => (
                  <SuggestionChemin
                    key={c.demande.need_id}
                    c={c}
                    onFait={() => undefined}
                    onPasCetteFois={() => {
                      const suivant = new Set(pasCetteFois)
                      suivant.add(c.demande.need_id)
                      setPasCetteFois(suivant)
                      localStorage.setItem(
                        CLE_PAS_CETTE_FOIS,
                        JSON.stringify(Array.from(suivant)),
                      )
                    }}
                  />
                ))}
              </ul>
            </section>
          )}

          <div
            className="space-y-5"
            hidden={
              vue === 'mois' || carteActive || (vue === 'semaine' && grille)
            }
          >
            {dayColumns.map(({ day, dayTrips }, dayIdx) => {
              const resaDuJour = reservations.filter(
                (r) =>
                  !trajetsCouvrants.has(r.trip_id) &&
                  sameCalendarDay(
                    toBrusselsWallClock(new Date(r.scheduled_at)),
                    day,
                  ),
              )
              if (dayTrips.length === 0 && resaDuJour.length === 0) return null
              return (
                <div key={dayIdx}>
                  <p className="island-kicker">
                    {DAY_LABELS[(weekdayOf(day) + 6) % 7]}{' '}
                    {String(day.d).padStart(2, '0')}/
                    {String(day.m).padStart(2, '0')}
                  </p>
                  <ul className="mt-2 space-y-3">
                    {/* Retour du 30/12 (B5) : une carte par activité et par
                        jour, deux cases « Emmène / Ramène » avec le
                        conducteur de chacune. (A7) Un seul indicateur
                        d'état par case : la pastille, sans icône en double. */}
                    {groupesDuJour(dayTrips).map((groupe) => {
                      const premier = groupe[0]
                      const childId = premier.trip_children[0]?.child_id
                      const teinte = teinteDe(childId)
                      const initiale = childId
                        ? (childName.get(childId)?.charAt(0).toUpperCase() ??
                          '·')
                        : '↺'
                      const tousAnnules = groupe.every(
                        (t) => t.status === 'annule',
                      )
                      const unSeul = groupe.length === 1
                      const pireFeu = groupe
                        .filter((t) => t.status !== 'annule')
                        .map((t) => feuTrajet(statutDe(t)))
                        .sort((a, b) => ORDRE_FEU[a] - ORDRE_FEU[b])[0]
                      return (
                        <li key={groupe.map((t) => t.id).join('-')}>
                          <div
                            style={pireFeu ? bordFeu(pireFeu) : undefined}
                            className={`rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] px-4 py-3 ${
                              tousAnnules ? 'opacity-55' : ''
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              {teinte ? (
                                <PastilleEnfant
                                  initiale={initiale}
                                  teinte={teinte}
                                />
                              ) : (
                                <Pastille initiale={initiale} teinte="creme" />
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="font-bold leading-snug text-[var(--forest)]">
                                  {majuscule(
                                    premier.activities?.label ?? 'Trajet',
                                  )}
                                  {childId && childName.get(childId)
                                    ? ` · ${childName.get(childId)}`
                                    : ''}
                                  {!premier.has_children && !childId
                                    ? ' · passage sans enfant'
                                    : ''}
                                </p>
                                <p className="mt-0.5 truncate text-xs text-gray-500">
                                  {lieuPourLeFoyer(premier.destination_label) ||
                                    lieuPourLeFoyer(premier.origin_label) ||
                                    premier.activities?.label ||
                                    ''}
                                </p>
                              </div>
                            </div>
                            <div
                              className={`mt-2.5 grid gap-2 ${unSeul ? 'grid-cols-1' : 'grid-cols-2'}`}
                            >
                              {groupe.map((trip) => {
                                const wall = toBrusselsWallClock(
                                  new Date(trip.scheduled_at),
                                )
                                const cancelled = trip.status === 'annule'
                                const statut = statutDe(trip)
                                const aOrganiser =
                                  !cancelled && statut === 'a_organiser'
                                const choisi = selectedTripId === trip.id
                                return (
                                  <button
                                    key={trip.id}
                                    type="button"
                                    onClick={() =>
                                      setSelectedTripId(choisi ? null : trip.id)
                                    }
                                    aria-pressed={choisi}
                                    className={`min-w-0 rounded-xl border-[1.5px] px-2.5 py-2 text-left ${
                                      choisi
                                        ? 'border-[var(--turquoise)] bg-[var(--menthe)]'
                                        : aOrganiser
                                          ? 'border-[#f0a58f] bg-[#fdeee9]'
                                          : 'border-[var(--bordure)] bg-white/60'
                                    }`}
                                  >
                                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                                      {trip.direction === 'aller'
                                        ? 'Emmène'
                                        : 'Ramène'}
                                    </span>
                                    <span
                                      className={`block text-sm font-bold tabular-nums text-[var(--forest)] ${cancelled ? 'line-through' : ''}`}
                                    >
                                      {formatTime(wall)}
                                    </span>
                                    <span className="block truncate text-xs text-gray-700">
                                      {conducteurDe(trip)}
                                    </span>
                                    {!cancelled && (
                                      <span className="mt-1 block">
                                        <StatutPastille statut={statut} />
                                      </span>
                                    )}
                                    {trip.published_to_hub && !cancelled && (
                                      <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                                        Publié au cercle
                                      </span>
                                    )}
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                          {groupe.map((trip) => {
                            const wall = toBrusselsWallClock(
                              new Date(trip.scheduled_at),
                            )
                            const cancelled = trip.status === 'annule'
                            const statut = statutDe(trip)
                            const aOrganiser =
                              !cancelled && statut === 'a_organiser'
                            const besoinTrajet = besoins.get(trip.id)
                            const montrerTrouver =
                              !cancelled &&
                              estAdulteDuFoyer &&
                              (aOrganiser ||
                                ((besoinTrajet === 'recherche' ||
                                  besoinTrajet === 'trouve') &&
                                  !trip.driver_id &&
                                  !trip.covered_by_trip_id &&
                                  statut !== 'passe'))
                            if (!montrerTrouver && !aOrganiser) return null
                            return (
                              <div
                                key={`actions-${trip.id}`}
                                className="mt-1.5"
                              >
                                {!unSeul && (
                                  <p className="text-xs font-semibold text-gray-600">
                                    {trip.direction === 'aller'
                                      ? 'Emmène'
                                      : 'Ramène'}{' '}
                                    · {formatTime(wall)}
                                  </p>
                                )}
                                {montrerTrouver && (
                                  <TrouverQuelquun
                                    tripId={trip.id}
                                    resume={[
                                      childId ? childName.get(childId) : null,
                                      `${jourLong(trip.scheduled_at)} ${formatTime(wall)}`,
                                      trip.activities?.label,
                                      trip.direction === 'aller'
                                        ? 'aller'
                                        : 'retour',
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                    besoin={besoinTrajet}
                                    demandeFoyer={demandesFoyer.get(trip.id)}
                                    autresAdultes={members.length > 1}
                                    onChange={() => {
                                      setCleDemandes((c) => c + 1)
                                      onChanged()
                                    }}
                                  />
                                )}
                                {aOrganiser && estAdulteDuFoyer && userId && (
                                  <BoutonJeConduis
                                    tripId={trip.id}
                                    userId={userId}
                                    onFait={() => {
                                      onTripPatched(trip.id, {
                                        driver_id: userId,
                                        status: 'couvert',
                                      })
                                      onChanged()
                                    }}
                                  />
                                )}
                              </div>
                            )
                          })}
                        </li>
                      )
                    })}
                    {resaDuJour.map((r) => (
                      <li key={r.request_id}>
                        <CarteReservation
                          r={r}
                          prenomEnfant={childName.get(r.child_id) ?? null}
                          teinteEnfant={teinteDe(r.child_id)}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              )
            })}
          </div>

          {selectedTrip && (
            <TripDetail
              key={selectedTrip.id}
              trip={selectedTrip}
              userId={userId}
              members={members}
              myHubs={myHubs}
              childName={
                selectedTrip.trip_children[0]
                  ? (childName.get(selectedTrip.trip_children[0].child_id) ??
                    null)
                  : null
              }
              onChanged={onChanged}
              onPatched={(patch) => onTripPatched(selectedTrip.id, patch)}
              onClose={() => setSelectedTripId(null)}
            />
          )}

          {showPassage && userId && (
            <PassageModal
              userId={userId}
              householdId={householdId}
              myHubs={myHubs}
              onCreated={() => {
                setShowPassage(false)
                onChanged()
              }}
              onClose={() => setShowPassage(false)}
            />
          )}
        </div>

        <BoutonBasLien to="/activites" icone={CalendarPlus}>
          Ajouter une activité
        </BoutonBasLien>
        {myHubs.length > 0 && (
          <p className="text-center text-sm text-gray-600">
            Vous passez devant un lieu du cercle sans enfant à bord ?{' '}
            <button
              type="button"
              onClick={() => setShowPassage(true)}
              className="font-semibold underline"
            >
              Je passe par là
            </button>
          </p>
        )}
      </div>
    </main>
  )
}

// « Je passe par là » (Doc v4 §4.1) : un parent signale un passage devant
// un lieu du hub, sans enfant à bord (has_children = false). Le trajet
// est publié couvert_ouvert : les autres familles peuvent demander une
// place pour leurs enfants. Vocabulaire UI centré sur les enfants.
// Document unique (C) et décision de Stéphane du 24/12 : « Domicile »
// ne dit pas d'où part le trajet. Le cercle voit le point de rendez-vous
// ou, seulement si le conducteur l'accepte, le nom de sa commune. Jamais
// le code postal ni l'adresse (0046 le vérifie aussi en base).
function ZoneDepart({
  id,
  zone,
  onChange,
}: {
  id: string
  zone: string | null
  onChange: (zone: string | null) => void
}) {
  return (
    <div>
      <label className="flex items-start gap-2 text-sm text-gray-700">
        <input
          type="checkbox"
          checked={zone !== null}
          onChange={(e) => onChange(e.target.checked ? '' : null)}
          className="mt-0.5"
        />
        <span>Afficher le nom de ma commune à la place de « Domicile »</span>
      </label>
      {zone !== null && (
        <input
          id={id}
          type="text"
          value={zone}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Ex. Rhode-Saint-Genèse"
          aria-label="Nom de la commune"
          maxLength={60}
          className="mt-2 w-full field-lagoon px-3 py-2 text-sm"
        />
      )}
      <p className="mt-1 text-xs text-gray-500">
        Le nom de la commune seulement : jamais l’adresse ni le code postal.
      </p>
    </div>
  )
}

function zoneInvalide(zone: string | null): string | null {
  if (zone === null) return null
  const z = zone.trim()
  if (z.length < 2) return 'Indiquez le nom de votre commune.'
  if (/\d/.test(z)) return 'Indiquez le nom de la commune, sans code postal.'
  return null
}

export function PassageModal({
  userId,
  householdId,
  myHubs,
  initial,
  onCreated,
  onClose,
}: {
  userId: string
  householdId: string
  myHubs: Array<HubOption>
  // Écran /aider, « Je pars maintenant » : date et heure pré-remplies.
  initial?: { date: string; time: string }
  onCreated: () => void
  onClose: () => void
}) {
  const [hubId, setHubId] = useState(myHubs[0].id)
  const [place, setPlace] = useState<PlaceValue>({ placeId: null, label: '' })
  const [direction, setDirection] = useState<TripDirection>('aller')
  const [date, setDate] = useState(initial?.date ?? '')
  const [time, setTime] = useState(initial?.time ?? '')
  const [seats, setSeats] = useState(1)
  const [zone, setZone] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (place.label.trim() === '') {
      setError('Indiquez le lieu devant lequel vous passez.')
      return
    }

    const [y, m, d] = date.split('-').map(Number)
    const [hh, mm] = time.split(':').map(Number)
    const scheduledAt = fromBrusselsWallClock({ y, m, d, hh, mm })
    if (scheduledAt.getTime() <= Date.now()) {
      setError('Choisissez un moment à venir.')
      return
    }

    if (zone === null) {
      setError(
        'Acceptez d’afficher le nom de votre commune : sans point de rendez-vous, c’est la seule indication de départ que voit le cercle.',
      )
      return
    }
    const zoneErreur = zoneInvalide(zone)
    if (zoneErreur) {
      setError(zoneErreur)
      return
    }

    const placeLabel = place.label.trim()
    setSubmitting(true)
    const { error: insertError } = await supabase.from('trips').insert({
      household_id: householdId,
      activity_id: null,
      hub_id: hubId,
      direction,
      status: 'couvert_ouvert',
      driver_id: userId,
      scheduled_at: scheduledAt.toISOString(),
      origin_label: direction === 'aller' ? HOME_LABEL : placeLabel,
      destination_label: direction === 'aller' ? placeLabel : HOME_LABEL,
      origin_place_id: direction === 'retour' ? place.placeId : null,
      destination_place_id: direction === 'aller' ? place.placeId : null,
      has_children: false,
      published_to_hub: true,
      seats_total: seats,
      seats_available: seats,
      departure_zone: zone.trim(),
    })
    setSubmitting(false)

    if (insertError) {
      setError(messageErreur(insertError))
      return
    }
    onCreated()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 pb-24"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Signaler un passage"
    >
      <div
        className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-3xl bg-[var(--creme)] p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="display-title text-2xl leading-tight">
          Je passe par là
        </h2>
        <p className="mt-1 text-sm text-gray-600">
          Vous passez devant un lieu du cercle ? Proposez des places : des
          enfants d'autres familles peuvent en profiter.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="passage-hub"
              className="block text-sm font-medium text-gray-700"
            >
              Cercle
            </label>
            <select
              id="passage-hub"
              value={hubId}
              onChange={(e) => setHubId(e.target.value)}
              className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
            >
              {myHubs.map((hub) => (
                <option key={hub.id} value={hub.id}>
                  {hub.name}
                </option>
              ))}
            </select>
          </div>

          <ZoneDepart id="passage-zone" zone={zone} onChange={setZone} />

          <div>
            <label
              htmlFor="passage-place"
              className="block text-sm font-medium text-gray-700"
            >
              Lieu
            </label>
            <PlaceField
              id="passage-place"
              householdId={householdId}
              value={place}
              onChange={setPlace}
              placeholder="Par exemple : école communale d'Alsemberg"
            />
          </div>

          <div>
            <label
              htmlFor="passage-direction"
              className="block text-sm font-medium text-gray-700"
            >
              Sens du passage
            </label>
            <select
              id="passage-direction"
              value={direction}
              onChange={(e) => setDirection(e.target.value as TripDirection)}
              className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
            >
              <option value="aller">Vers le lieu (aller)</option>
              <option value="retour">Depuis le lieu (retour)</option>
            </select>
          </div>

          <div className="flex gap-3">
            <div className="flex-1">
              <label
                htmlFor="passage-date"
                className="block text-sm font-medium text-gray-700"
              >
                Date
              </label>
              <input
                id="passage-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
              />
            </div>
            <div className="flex-1">
              <label
                htmlFor="passage-time"
                className="block text-sm font-medium text-gray-700"
              >
                Heure
              </label>
              <input
                id="passage-time"
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="passage-seats"
              className="block text-sm font-medium text-gray-700"
            >
              Places offertes aux autres familles
            </label>
            <select
              id="passage-seats"
              value={seats}
              onChange={(e) => setSeats(Number(e.target.value))}
              className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
            >
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
              {error}
            </p>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 btn-ghost px-4 py-2 text-sm"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 btn-lagoon px-4 py-3 text-sm font-semibold"
            >
              {submitting ? 'Publication…' : 'Publier au cercle'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function TripDetail({
  trip,
  userId,
  members,
  myHubs,
  childName,
  onChanged,
  onPatched,
  onClose,
}: {
  trip: Trip
  userId: string | null
  members: Array<Member>
  myHubs: Array<HubOption>
  childName: string | null
  onChanged: () => void
  onPatched: (patch: Partial<Trip>) => void
  onClose: () => void
}) {
  const [driverId, setDriverId] = useState(trip.driver_id ?? '')
  const [saving, setSaving] = useState(false)
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const wall = toBrusselsWallClock(new Date(trip.scheduled_at))
  const dateLabel = new Date(trip.scheduled_at).toLocaleDateString('fr-BE', {
    timeZone: BRUSSELS_TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })

  // Attribution HUMAINE uniquement : le conducteur est choisi ici par un
  // membre du foyer, jamais assigné automatiquement.
  async function saveDriver(newDriverId: string) {
    setError(null)
    setSaving(true)
    setDriverId(newDriverId)

    const { error: updateError } = await supabase
      .from('trips')
      .update({
        driver_id: newDriverId === '' ? null : newDriverId,
        status: newDriverId === '' ? 'non_couvert' : 'couvert',
        updated_at: new Date().toISOString(),
      })
      .eq('id', trip.id)

    if (updateError) {
      setError(messageErreur(updateError))
      setSaving(false)
      return
    }

    setSaving(false)
    // Mise à jour immédiate de la grille, refetch en arrière-plan.
    onPatched({
      driver_id: newDriverId === '' ? null : newDriverId,
      status: newDriverId === '' ? 'non_couvert' : 'couvert',
    })
    onChanged()
  }

  // Exception ponctuelle : on annule CE trajet, l'activité récurrente
  // n'est pas touchée. Le trajet annulé n'est pas recréé par la
  // génération (même clé activité/direction/horaire).
  async function setStatus(status: TripStatus) {
    setError(null)
    setSaving(true)

    const { error: updateError } = await supabase
      .from('trips')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', trip.id)

    if (updateError) {
      setError(messageErreur(updateError))
      setSaving(false)
      return
    }

    setSaving(false)
    setConfirmingCancel(false)
    onPatched({ status })
    onChanged()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 pb-24"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Détail du trajet"
    >
      <div
        className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-3xl bg-[var(--creme)] p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="display-title text-2xl leading-tight">
              {trip.activities?.label ?? 'Trajet'} —{' '}
              {trip.direction === 'aller' ? 'aller' : 'retour'}
              {trip.status === 'annule' && ' (annulé)'}
            </h2>
            <p className="mt-1 text-sm text-gray-600">
              {dateLabel} à {formatTime(wall)}
              {childName && ` · ${childName}`}
            </p>
            {trip.linked_trip_id && (
              <p
                className="mt-1 text-xs"
                style={{ color: 'var(--turquoise-deep)' }}
              >
                Aller-retour lié — l'autre sens existe dans la semaine, il se
                couvre indépendamment.
              </p>
            )}
            <p className="text-sm text-gray-500">
              {lieuPourLeFoyer(trip.origin_label)} →{' '}
              {lieuPourLeFoyer(trip.destination_label)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-full bg-[var(--menthe)] px-3 py-1 text-sm font-semibold text-[var(--forest)]"
          >
            Fermer
          </button>
        </div>

        {/* Supplément du 29/12, point 2 : toucher un trajet mène tout de
            suite à sa fiche complète (rendez-vous, qui conduit, Appeler). */}
        <Link
          to="/trajet/$id"
          params={{ id: trip.covered_by_trip_id ?? trip.id }}
          className="mt-4 btn-lagoon flex w-full items-center justify-between rounded-[20px] px-5 py-3.5 text-left text-base font-semibold no-underline"
        >
          <span className="flex items-center gap-3">
            <FileText aria-hidden className="h-6 w-6" strokeWidth={2.2} />
            Fiche du trajet : rendez-vous, conducteur
          </span>
          <ArrowRight aria-hidden className="h-5 w-5" />
        </Link>

        {/* Lot 6 (étape 2) : le conducteur se désiste, les familles des
            enfants à bord sont prévenues (alerte de sécurité). */}
        {trip.status !== 'annule' &&
          trip.driver_id !== null &&
          trip.driver_id === userId &&
          new Date(trip.scheduled_at).getTime() > Date.now() && (
            <div className="mt-4">
              <BoutonJeNePeuxPlus
                tripId={trip.id}
                onFait={() => {
                  onChanged()
                  onClose()
                }}
              />
            </div>
          )}

        {/* Lot 2 (étape 2) : un trajet à couvrir se cherche pour lui-même
            dans les cercles, et se partage dans un groupe WhatsApp. */}
        {trip.status === 'non_couvert' &&
          new Date(trip.scheduled_at).getTime() > Date.now() && (
            <div className="mt-4 grid gap-2">
              <Link
                to="/hubs"
                search={{ trajet: trip.id }}
                className="block btn-lagoon px-4 py-3 text-center text-base font-semibold no-underline"
              >
                Chercher une place
              </Link>
              <Link
                to="/hubs"
                search={{ trajet: trip.id }}
                className="block btn-ghost px-4 py-2.5 text-center text-sm font-semibold no-underline"
              >
                Demander dans un groupe WhatsApp
              </Link>
            </div>
          )}

        {trip.status !== 'annule' && (
          <div className="mt-4">
            <p
              id={`driver-label-${trip.id}`}
              className="mb-2 text-sm font-bold text-[var(--forest)]"
            >
              Conducteur
            </p>
            {/* Attribution humaine : une ligne par membre du foyer, un
                seul choix possible, jamais d'assignation automatique. */}
            <div
              role="group"
              aria-labelledby={`driver-label-${trip.id}`}
              className="space-y-2"
            >
              {members.map((member) => {
                const choisi = driverId === member.user_id
                return (
                  <button
                    key={member.user_id}
                    type="button"
                    disabled={saving}
                    aria-pressed={choisi}
                    onClick={() => void saveDriver(member.user_id)}
                    className={`flex w-full items-center gap-3 rounded-2xl border-[1.5px] px-4 py-3 text-left disabled:opacity-60 ${
                      choisi
                        ? 'border-[var(--turquoise)] bg-[var(--menthe)]'
                        : 'border-[var(--bordure)] bg-[var(--carte)]'
                    }`}
                  >
                    <Pastille
                      initiale={memberName(member).charAt(0).toUpperCase()}
                      teinte="lavande"
                    />
                    <span className="min-w-0 flex-1 font-bold text-[var(--forest)]">
                      {memberName(member)}
                    </span>
                    {choisi && (
                      <IconeStatut statut="ok" libelle="Conducteur désigné" />
                    )}
                  </button>
                )
              })}
              <button
                type="button"
                disabled={saving}
                aria-pressed={driverId === ''}
                onClick={() => void saveDriver('')}
                className={`flex w-full items-center gap-3 rounded-2xl border-[1.5px] px-4 py-3 text-left disabled:opacity-60 ${
                  driverId === ''
                    ? 'border-[#f0a58f] bg-[#fdeee9]'
                    : 'border-[var(--bordure)] bg-[var(--carte)]'
                }`}
              >
                <Pastille icone={TriangleAlert} teinte="blanc" />
                <span className="min-w-0 flex-1 font-bold text-[var(--forest)]">
                  Personne pour le moment (à organiser)
                </span>
                {driverId === '' && (
                  <IconeStatut statut="alerte" libelle="À couvrir" />
                )}
              </button>
            </div>
          </div>
        )}

        {trip.status !== 'annule' && (
          <PublishSection
            trip={trip}
            myHubs={myHubs}
            onPatched={onPatched}
            onChanged={onChanged}
          />
        )}

        {trip.status !== 'annule' && userId && trip.driver_id === userId && (
          <DropoffSection trip={trip} />
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {trip.status === 'annule' ? (
            <button
              type="button"
              onClick={() =>
                void setStatus(trip.driver_id ? 'couvert' : 'non_couvert')
              }
              disabled={saving}
              className="btn-ghost px-3.5 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-60"
            >
              Rétablir ce trajet
            </button>
          ) : confirmingCancel ? (
            <>
              <span className="text-sm text-red-800">
                Annuler ce trajet uniquement ? L’activité n’est pas modifiée.
              </span>
              <button
                type="button"
                onClick={() => setConfirmingCancel(false)}
                disabled={saving}
                className="btn-ghost px-3.5 py-1.5 text-sm"
              >
                Non
              </button>
              <button
                type="button"
                onClick={() => void setStatus('annule')}
                disabled={saving}
                className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Oui, annuler
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingCancel(true)}
              className="rounded-full border border-red-200 px-3.5 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50"
            >
              Annuler ce trajet
            </button>
          )}
        </div>

        {error && (
          <p className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        )}

        {trip.status !== 'annule' &&
          new Date(trip.scheduled_at) > new Date() && (
            <DeplacerDate tripId={trip.id} onChanged={onChanged} />
          )}

        <div className="mt-5 space-y-3">
          <p className="text-center text-sm">
            <Link
              to="/signaler"
              search={{ trajet: trip.id }}
              className="text-gray-600 underline hover:text-gray-900"
            >
              Signaler un problème sur ce trajet
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}

// Planche 64 : déplacer UNE date, sans toucher aux autres de la série.
// Refusé par la base si une autre famille est concernée : la modification
// passe alors par le dossier de la demande (0036).
function DeplacerDate({
  tripId,
  onChanged,
}: {
  tripId: string
  onChanged: () => void
}) {
  const [ouvert, setOuvert] = useState(false)
  const [valeur, setValeur] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)

  async function deplacer() {
    if (!valeur) return
    setErreur(null)
    const [date, heure] = valeur.split('T')
    const [y, m, d] = date.split('-').map(Number)
    const [hh, mm] = heure.split(':').map(Number)
    const { error } = await supabase.rpc('move_trip_occurrence', {
      p_trip: tripId,
      p_new_at: fromBrusselsWallClock({ y, m, d, hh, mm }).toISOString(),
    })
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setOuvert(false)
    onChanged()
  }

  if (!ouvert) {
    return (
      <div className="mt-4">
        <LigneBouton
          icone={CalendarClock}
          teinte="creme"
          titre="Déplacer cette date seulement"
          sousTitre="Les autres dates de la série ne changent pas"
          onClick={() => setOuvert(true)}
        />
      </div>
    )
  }
  return (
    <div className="mt-4 space-y-2 rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 text-sm">
      <label className="block text-gray-700">
        Nouvelle date et heure de départ
        <input
          type="datetime-local"
          value={valeur}
          onChange={(e) => setValeur(e.target.value)}
          className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
        />
      </label>
      <p className="text-xs text-gray-500">
        Les autres dates de la série ne changent pas.
      </p>
      {erreur && <p className="text-red-700">{erreur}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setOuvert(false)}
          className="btn-ghost px-3 py-1.5 text-sm"
        >
          Annuler
        </button>
        <button
          type="button"
          disabled={!valeur}
          onClick={() => void deplacer()}
          className="btn-lagoon px-3 py-1.5 text-sm font-semibold"
        >
          Déplacer
        </button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------
// Publication vers un hub (interdit n°9 : côté hub, ce trajet ne sera
// lu que via hub_trips_view — jamais private_note, prénom d'enfant ou
// contact). La dépublication ramène le trajet dans le cercle intime.
// ---------------------------------------------------------------------
export function PublishSection({
  trip,
  myHubs,
  onPatched,
  onChanged,
}: {
  trip: Trip
  myHubs: Array<HubOption>
  onPatched: (patch: Partial<Trip>) => void
  onChanged: () => void
}) {
  const { profile } = useAuth()
  const [hubId, setHubId] = useState(myHubs[0]?.id ?? '')
  const [seats, setSeats] = useState('2')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [needsCount, setNeedsCount] = useState<number | null>(null)
  const [meetingPoints, setMeetingPoints] = useState<
    Array<{
      id: string
      label: string
      is_default: boolean
      distance_km?: number | null
    }>
  >([])
  const [meetingPointId, setMeetingPointId] = useState('')
  const [zone, setZone] = useState<string | null>(trip.departure_zone)
  // Lot 5 (étape 2) : offre remplie d'avance, réservation en un appui.
  const heureTrajet = (() => {
    const w = toBrusselsWallClock(new Date(trip.scheduled_at))
    const p = (n: number) => String(n).padStart(2, '0')
    return `${p(w.hh)}:${p(w.mm)}`
  })()
  const [offreFerme, setOffreFerme] = useState(true)
  const [offreLieu, setOffreLieu] = useState('')
  const [offreHeure, setOffreHeure] = useState(heureTrajet)
  const [offreRehausseurs, setOffreRehausseurs] = useState('0')
  const [offreUrgence, setOffreUrgence] = useState('')

  const publishedHub = myHubs.find((h) => h.id === trip.hub_id)

  // Points de rendez-vous du hub visé (Doc1 §12.1) : le conducteur peut
  // en choisir un à la publication. Préselection du point par défaut.
  const targetHubId = trip.published_to_hub ? trip.hub_id : hubId
  useEffect(() => {
    if (!targetHubId) {
      setMeetingPoints([])
      return
    }
    let cancelled = false
    // 27/12 : seulement les points suggérés au parent (validés, ou ayant
    // servi) et ceux de son foyer, du plus proche au plus loin.
    void supabase
      .rpc('hub_meeting_points_for_me', { p_hub: targetHubId })
      .then(({ data: tous }) => {
        if (cancelled || !tous) return
        const data = tous
          .filter((mp) => mp.suggere || mp.mien)
          .map((mp) => ({
            id: mp.id,
            label: mp.label,
            is_default: mp.is_default,
            distance_km: mp.distance_km,
          }))
        setMeetingPoints(data)
        setMeetingPointId(
          trip.meeting_point_id ??
            pointParDefaut(
              trip.direction === 'aller'
                ? trip.destination_label
                : trip.origin_label,
              myHubs.find((h) => h.id === targetHubId)?.place_label ?? null,
              data,
            ),
        )
      })
    return () => {
      cancelled = true
    }
  }, [
    targetHubId,
    trip.meeting_point_id,
    trip.direction,
    trip.destination_label,
    trip.origin_label,
    myHubs,
  ])

  // Combien de familles du hub ont un besoin correspondant ? Un COMPTE,
  // jamais une liste ni un nom (fonction 0012). Purement informatif :
  // rien n'est réservé, chaque famille décide de demander.
  useEffect(() => {
    if (!trip.published_to_hub) {
      setNeedsCount(null)
      return
    }
    let cancelled = false
    void supabase
      .rpc('hub_trip_matching_needs_count', { p_trip: trip.id })
      .then(({ data }) => {
        if (!cancelled && typeof data === 'number') setNeedsCount(data)
      })
    return () => {
      cancelled = true
    }
  }, [trip.id, trip.published_to_hub])

  async function publish() {
    setError(null)
    const seatCount = Number(seats)
    if (!hubId || !Number.isInteger(seatCount) || seatCount < 1) {
      setError('Choisissez un cercle et un nombre de places valide.')
      return
    }
    const viaDomicile =
      trip.origin_label === HOME_LABEL || trip.destination_label === HOME_LABEL
    if (viaDomicile && meetingPointId === '' && zone === null) {
      setError(
        'Choisissez un point de rendez-vous, ou acceptez d’afficher le nom de votre commune, avant de publier.',
      )
      return
    }
    const zoneErreur = zoneInvalide(zone)
    if (zoneErreur) {
      setError(zoneErreur)
      return
    }
    const lieuOffre =
      offreLieu.trim() ||
      meetingPoints.find((mp) => mp.id === meetingPointId)?.label ||
      ''
    if (offreFerme) {
      if (lieuOffre.length < 3 || lieuOffre.toLowerCase() === 'domicile') {
        setError(
          'Indiquez le lieu précis de prise en charge (jamais « Domicile »).',
        )
        return
      }
      if (offreUrgence.trim().length < 3) {
        setError('Indiquez un contact en cas d’urgence ou de retard.')
        return
      }
    }
    setSubmitting(true)

    const patch = {
      hub_id: hubId,
      published_to_hub: true,
      departure_zone: zone === null ? null : zone.trim(),
      seats_total: seatCount,
      seats_available: seatCount,
      meeting_point_id: meetingPointId === '' ? null : meetingPointId,
      status: 'couvert_ouvert' as TripStatus,
    }
    const { error: updateError } = await supabase
      .from('trips')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', trip.id)

    if (updateError) {
      setError(messageErreur(updateError))
      setSubmitting(false)
      return
    }

    const offreErreur = offreFerme
      ? (
          await supabase.from('trip_offers').upsert({
            trip_id: trip.id,
            pickup_label: lieuOffre,
            pickup_at: (() => {
              const w = toBrusselsWallClock(new Date(trip.scheduled_at))
              const [hh, mm] = offreHeure.split(':').map(Number)
              return fromBrusselsWallClock({ ...w, hh, mm }).toISOString()
            })(),
            boosters: Math.max(0, Math.min(8, Number(offreRehausseurs) || 0)),
            emergency: offreUrgence.trim(),
            created_by: profile?.id ?? '',
          })
        ).error
      : (await supabase.from('trip_offers').delete().eq('trip_id', trip.id))
          .error
    if (offreErreur) {
      setError(messageErreur(offreErreur))
      setSubmitting(false)
      return
    }

    setSubmitting(false)
    onPatched(patch)
    onChanged()
  }

  async function unpublish() {
    setError(null)
    setSubmitting(true)
    await supabase.from('trip_offers').delete().eq('trip_id', trip.id)

    const patch = {
      hub_id: null,
      published_to_hub: false,
      seats_total: null,
      seats_available: null,
      meeting_point_id: null,
      status: (trip.driver_id ? 'couvert' : 'non_couvert') as TripStatus,
    }
    const { error: updateError } = await supabase
      .from('trips')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', trip.id)

    if (updateError) {
      setError(messageErreur(updateError))
      setSubmitting(false)
      return
    }

    setSubmitting(false)
    onPatched(patch)
    onChanged()
  }

  if (myHubs.length === 0) return null

  // Même règle que hub_trips_view (0046) : « Domicile » n'est jamais
  // montré au cercle.
  function vuDuCercle(label: string | null, defaut: string): string {
    if (label !== HOME_LABEL) return label ?? defaut
    const mp = meetingPoints.find((p) => p.id === meetingPointId)
    if (mp) return mp.label
    if (zone !== null && zone.trim() !== '') return zone.trim()
    return `${defaut} à préciser`
  }

  const nbPlaces = Number(seats)
  const horaire = new Date(trip.scheduled_at).toLocaleString('fr-BE', {
    timeZone: BRUSSELS_TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  })

  return (
    <div className="mt-5">
      <h3 className="text-sm font-bold text-[var(--forest)]">
        Partage au cercle
      </h3>

      {trip.published_to_hub ? (
        <div className="mt-2 space-y-2">
          <LigneCarte
            actif
            icone={Users}
            teinte="blanc"
            titre={`Publié vers « ${publishedHub?.name ?? 'un cercle'} »`}
            sousTitre={`${trip.seats_available ?? 0} place${
              (trip.seats_available ?? 0) > 1 ? 's' : ''
            } restante${(trip.seats_available ?? 0) > 1 ? 's' : ''} sur les ${
              trip.seats_total ?? 0
            } offertes aux autres familles.`}
            statut="ok"
            libelleStatut="Publié"
          />
          {trip.meeting_point_id && (
            <p className="px-1 text-sm text-gray-600">
              📍 Rendez-vous :{' '}
              {meetingPoints.find((mp) => mp.id === trip.meeting_point_id)
                ?.label ?? 'point de rendez-vous du cercle'}
            </p>
          )}
          {needsCount !== null && needsCount > 0 && (
            <p className="px-1 text-sm text-[var(--turquoise-deep)]">
              {needsCount} famille{needsCount > 1 ? 's' : ''} du cercle{' '}
              {needsCount > 1 ? 'ont' : 'a'} un besoin proche de ce trajet (même
              jour, horaire et lieu similaires). Elles ne sont pas nommées :
              chacune décide d’envoyer une demande.
            </p>
          )}
          <button
            type="button"
            onClick={() => void unpublish()}
            disabled={submitting}
            className="btn-ghost px-3.5 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Dépublication…' : 'Dépublier du cercle'}
          </button>
        </div>
      ) : !trip.driver_id ? (
        <p className="mt-2 text-sm text-gray-600">
          Désignez d’abord un conducteur pour pouvoir proposer des places au
          cercle.
        </p>
      ) : (
        <div className="mt-2 space-y-3">
          <div className="grid gap-3 rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4">
            <div>
              <label
                htmlFor={`publish-hub-${trip.id}`}
                className="block text-sm font-medium text-gray-700"
              >
                Cercle
              </label>
              <select
                id={`publish-hub-${trip.id}`}
                value={hubId}
                onChange={(e) => setHubId(e.target.value)}
                className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
              >
                {myHubs.map((hub) => (
                  <option key={hub.id} value={hub.id}>
                    {hub.name}
                  </option>
                ))}
              </select>
            </div>
            {meetingPoints.length > 0 && (
              <div>
                <label
                  htmlFor={`publish-mp-${trip.id}`}
                  className="block text-sm font-medium text-gray-700"
                >
                  Point de rendez-vous
                </label>
                <select
                  id={`publish-mp-${trip.id}`}
                  value={meetingPointId}
                  onChange={(e) => setMeetingPointId(e.target.value)}
                  className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
                >
                  <option value="">Aucun</option>
                  {meetingPoints.map((mp) => (
                    <option key={mp.id} value={mp.id}>
                      {mp.label}
                      {mp.is_default ? ' (par défaut)' : ''}
                      {mp.distance_km != null
                        ? ` · ${String(mp.distance_km).replace('.', ',')} km`
                        : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {meetingPointId === '' && (
              <ZoneDepart
                id={`publish-zone-${trip.id}`}
                zone={zone}
                onChange={setZone}
              />
            )}
            <div>
              <label
                htmlFor={`publish-seats-${trip.id}`}
                className="block text-sm font-medium text-gray-700"
              >
                Places offertes aux autres familles
              </label>
              <input
                id={`publish-seats-${trip.id}`}
                type="number"
                min={1}
                max={8}
                value={seats}
                onChange={(e) => setSeats(e.target.value)}
                className="mt-1 w-24 field-lagoon px-3 py-2 text-sm"
              />
            </div>
            <label className="flex items-start gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={offreFerme}
                onChange={(e) => setOffreFerme(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <span className="font-medium">Réservation en un appui</span>
                <span className="block text-xs text-gray-500">
                  Les familles réservent directement sur votre offre ; la
                  discussion reste possible. Décochez pour tout régler en
                  discussion.
                </span>
              </span>
            </label>
            {offreFerme && (
              <div className="grid gap-3 rounded-2xl bg-white/60 p-3">
                <label className="block text-sm font-medium text-gray-700">
                  Lieu de prise en charge
                  <input
                    value={offreLieu}
                    onChange={(e) => setOffreLieu(e.target.value)}
                    placeholder={
                      meetingPoints.find((mp) => mp.id === meetingPointId)
                        ?.label ?? 'Ex. : parking du club, côté entrée'
                    }
                    className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-sm font-medium text-gray-700">
                  Heure de prise en charge
                  <input
                    type="time"
                    value={offreHeure}
                    onChange={(e) => setOffreHeure(e.target.value)}
                    className="mt-1 w-32 field-lagoon px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-sm font-medium text-gray-700">
                  Rehausseurs disponibles dans la voiture
                  <input
                    type="number"
                    min={0}
                    max={8}
                    value={offreRehausseurs}
                    onChange={(e) => setOffreRehausseurs(e.target.value)}
                    className="mt-1 w-24 field-lagoon px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-sm font-medium text-gray-700">
                  Contact en cas d’urgence ou de retard
                  <input
                    value={offreUrgence}
                    onChange={(e) => setOffreUrgence(e.target.value)}
                    placeholder="Prénom et téléphone"
                    className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
                  />
                  <span className="mt-1 block text-xs font-normal text-gray-500">
                    Remis seulement à la famille qui réserve, jamais au cercle.
                  </span>
                </label>
              </div>
            )}
          </div>

          {/* Planches 17, 27 et 36 : ce que verront les familles du hub,
              avant de publier. C'est exactement ce que hub_trips_view
              expose : jamais d'adresse, de prénom d'enfant, de contact
              ni de note privée. */}
          <section aria-labelledby={`apercu-${trip.id}`} className="space-y-2">
            <h4
              id={`apercu-${trip.id}`}
              className="text-sm font-bold text-[var(--forest)]"
            >
              Ce que verront les familles du cercle
            </h4>
            <LigneCarte
              initiale={(profile?.first_name ?? 'V').charAt(0).toUpperCase()}
              teinte="peche"
              titre={profile?.first_name ?? 'Votre prénom'}
              sousTitre="Votre prénom d’usage · aucun enfant nommé"
              statut="info"
              libelleStatut="Visible"
            />
            <LigneCarte
              icone={Globe2}
              teinte="creme"
              titre={`${trip.direction === 'aller' ? 'Aller' : 'Retour'} · ${horaire}`}
              sousTitre={`${vuDuCercle(trip.origin_label, 'Départ')} → ${vuDuCercle(
                trip.destination_label,
                'Arrivée',
              )}`}
              statut="ok"
              libelleStatut="Visible"
            />
            <LigneCarte
              actif
              icone={Users}
              teinte="blanc"
              titre={`${seats} place${nbPlaces > 1 ? 's' : ''} offerte${nbPlaces > 1 ? 's' : ''}`}
              sousTitre="Et le nombre d’enfants à bord, sans prénom"
              statut="ok"
              libelleStatut="Visible"
            />
            <LigneCarte
              icone={ShieldAlert}
              teinte="lavande"
              titre="Jamais visible"
              sousTitre="Votre adresse, le prénom de vos enfants, vos coordonnées, vos notes privées. Publier ne réserve rien : une famille pourra vous demander à échanger. Vous pouvez retirer l’offre tant que personne n’a réservé."
            />
          </section>
          <BoutonBas
            icone={Send}
            onClick={() => void publish()}
            disabled={submitting}
          >
            {submitting ? 'Publication…' : 'Publier'}
          </BoutonBas>
        </div>
      )}

      {error && (
        <p className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------
// Bulletin de trajet (Doc1 §12.2) : le CONDUCTEUR confirme le dépôt de
// chaque enfant à bord. La liste nominative vient du RPC
// trip_children_aboard, réservé au conducteur — seul chemin par lequel
// le prénom d'un enfant d'un autre foyer lui parvient. Le parent de
// l'enfant voit la confirmation de son côté (/demandes), personne
// d'autre (cloisonnement §12.4).
// ---------------------------------------------------------------------
interface AboardChild {
  child_id: string
  first_name: string
  is_own_child: boolean
}

interface DropoffRow {
  child_id: string
  confirmed_at: string
}

function DropoffSection({ trip }: { trip: Trip }) {
  const [aboard, setAboard] = useState<Array<AboardChild>>([])
  const [confirmations, setConfirmations] = useState<Array<DropoffRow>>([])
  const [reminderMinutes, setReminderMinutes] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [busyChildId, setBusyChildId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [aboardResult, confirmationsResult, delayResult] = await Promise.all([
      supabase.rpc('trip_children_aboard', { p_trip: trip.id }),
      supabase
        .from('trip_dropoff_confirmations')
        .select('child_id, confirmed_at')
        .eq('trip_id', trip.id),
      supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'dropoff_reminder_minutes')
        .maybeSingle(),
    ])

    const firstError = aboardResult.error ?? confirmationsResult.error
    if (firstError || !aboardResult.data || !confirmationsResult.data) {
      setError(messageErreur(firstError))
      setLoading(false)
      return
    }

    setAboard(aboardResult.data)
    setConfirmations(confirmationsResult.data)
    // Le délai de relance est un paramètre app_settings (Doc1 §12.2),
    // jamais une constante dans le code.
    setReminderMinutes(delayResult.data ? Number(delayResult.data.value) : null)
    setLoading(false)
  }, [trip.id])

  useEffect(() => {
    void load()
  }, [load])

  async function confirmDropoff(childId: string) {
    setError(null)
    setBusyChildId(childId)

    const { data: userData } = await supabase.auth.getUser()
    const uid = userData.user?.id
    if (!uid) {
      setError('Session expirée, reconnectez-vous.')
      setBusyChildId(null)
      return
    }

    const { error: insertError } = await supabase
      .from('trip_dropoff_confirmations')
      .insert({ trip_id: trip.id, child_id: childId, confirmed_by: uid })

    setBusyChildId(null)
    if (insertError && insertError.code !== '23505') {
      setError(messageErreur(insertError))
      return
    }
    // 23505 : déjà confirmé (double clic) — l'état réel est rechargé.
    void load()
  }

  async function undoDropoff(childId: string) {
    setError(null)
    setBusyChildId(childId)

    const { error: deleteError } = await supabase
      .from('trip_dropoff_confirmations')
      .delete()
      .eq('trip_id', trip.id)
      .eq('child_id', childId)

    setBusyChildId(null)
    if (deleteError) {
      setError(messageErreur(deleteError))
      return
    }
    void load()
  }

  if (loading) {
    return (
      <div className="mt-4 border-t border-gray-200 pt-4">
        <p className="text-sm text-gray-500">Chargement du bulletin…</p>
      </div>
    )
  }

  if (aboard.length === 0) {
    return null
  }

  const confirmedByChild = new Map(
    confirmations.map((c) => [c.child_id, c.confirmed_at]),
  )
  const unconfirmed = aboard.filter((c) => !confirmedByChild.has(c.child_id))
  const scheduledMs = new Date(trip.scheduled_at).getTime()
  // Règle du porteur : une remise ne se confirme pas avant d'avoir eu
  // lieu. La base refuse l'insertion (policy dropoff_driver_insert) ;
  // ici on explique au lieu d'offrir un bouton qui échouerait.
  const commence = Date.now() >= scheduledMs
  const overdue =
    reminderMinutes !== null &&
    unconfirmed.length > 0 &&
    Date.now() > scheduledMs + reminderMinutes * 60_000

  return (
    <div className="mt-4 border-t border-gray-200 pt-4">
      <h3 className="text-sm font-bold text-[var(--forest)]">
        Bulletin de trajet
      </h3>
      <p className="mt-1 text-xs text-gray-500">
        Confirmez le dépôt de chaque enfant à bord. Le parent de l’enfant voit
        la confirmation de son côté.
      </p>

      {!commence && (
        <p className="mt-2 text-xs text-gray-500">
          Le trajet n’a pas encore commencé : le dépôt se confirme une fois
          qu’il a eu lieu.
        </p>
      )}

      {overdue && (
        <p className="mt-2 rounded-md bg-amber-50 p-3 text-sm text-amber-800">
          L’heure du trajet est passée depuis plus de {reminderMinutes} minutes
          : merci de confirmer le dépôt des enfants.
        </p>
      )}

      <ul className="mt-2 divide-y divide-gray-100">
        {aboard.map((child) => {
          const confirmedAt = confirmedByChild.get(child.child_id)
          return (
            <li
              key={child.child_id}
              className="flex items-center justify-between gap-3 py-2"
            >
              <span className="text-sm text-gray-900">{child.first_name}</span>
              {confirmedAt ? (
                <span className="flex items-center gap-2">
                  <span className="text-sm text-green-700">
                    Déposé à{' '}
                    {formatTime(toBrusselsWallClock(new Date(confirmedAt)))}
                  </span>
                  <button
                    type="button"
                    onClick={() => void undoDropoff(child.child_id)}
                    disabled={busyChildId === child.child_id}
                    className="text-xs text-gray-400 underline hover:text-gray-600 disabled:cursor-not-allowed"
                  >
                    Annuler
                  </button>
                </span>
              ) : commence ? (
                <button
                  type="button"
                  onClick={() => void confirmDropoff(child.child_id)}
                  disabled={busyChildId === child.child_id}
                  className="rounded-md bg-green-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Confirmer le dépôt
                </button>
              ) : (
                <span className="text-xs text-gray-500">Après le trajet</span>
              )}
            </li>
          )
        })}
      </ul>

      {error && (
        <p className="mt-2 rounded-md bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
    </div>
  )
}
