import { useCallback, useEffect, useRef, useState } from 'react'
import { CarteCercle } from '@/components/CarteCercle'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { ModerationHub } from '@/components/ModerationHub'
import { ReservationDirecte, useOffre } from '@/components/ReservationDirecte'
import { RelierCercles, usePistesChemin } from '@/components/CercleChemin'
import {
  EcrireIntermediaire,
  lienIntermediaire,
  usePlusLoin,
} from '@/components/CercleProximite'
import { IllustrationPicto, PictoCercle } from '@/components/Pictos'
import {
  forgetInvitation,
  invitationLink,
  invitationMessage,
  readInvitation,
  shareRequestMessage,
  whatsappShareUrl,
} from '@/lib/invitation'
import { fetchConciergeSettings, hubSoloIsStagnant } from '@/lib/concierge'
import {
  BoutonBas,
  CarteVedette,
  Etiquette,
  LigneBouton,
  LigneCarte,
  Pastille,
  TitreEcran,
} from '@/components/ui-mooveee'
import {
  Bell,
  CalendarDays,
  Car,
  Clock3,
  House,
  Info,
  MapPinned,
  Plus,
  QrCode,
  Users,
} from 'lucide-react'

import type { ConciergeSettings } from '@/lib/concierge'
import type { FormEvent } from 'react'
import type { Database } from '@/types/database'
import { messageErreur } from '@/lib/erreurs'
import { labelMatch } from '@/lib/rendezvous'
import { lireApercuInvitation } from '@/lib/apercuInvitation'
import { DemandesDesFamilles } from '@/components/TrouverQuelquun'
import { BoutonVocal } from '@/components/BoutonVocal'
import { PlaceField } from '@/components/PlaceField'
import { lireLieu } from '@/lib/places'
import type { LieuComplet } from '@/lib/places'
import type { PlaceValue } from '@/components/PlaceField'
import {
  REFUS_NUMERO,
  RAPPEL_POINT,
  adresseDeMaison,
  distanceLisible,
  pointsDuQuartier,
} from '@/lib/lieux-regles'

type HubKind = Database['public']['Enums']['hub_kind']
type HubStatus = Database['public']['Enums']['hub_status']

const KIND_LABELS: Record<HubKind, string> = {
  ecole: 'École',
  club: 'Club',
  quartier: 'Quartier',
  conservatoire: 'Conservatoire',
  autre: 'Autre',
}

const STATUS_LABELS: Record<HubStatus, string> = {
  solo: 'En démarrage',
  active: 'Actif',
  structured: 'Structuré',
}

// ---------------------------------------------------------------------
// Pacte de Hub — version 1.0, texte en dur pour l'instant.
// L'acceptation est enregistrée dans hub_pact_acceptances avec la
// version : un membre qui n'a pas accepté la version courante ne peut
// pas accéder au hub.
// ---------------------------------------------------------------------
const PACT_VERSION = '1.0'
// La première ligne change selon le geste : créer un hub et le
// rejoindre ne sont pas la même chose, et le créateur en devient
// responsable (retour du porteur, 30/10/2026). Les engagements
// suivants sont identiques, la version du pacte aussi.
const PACT_PREMIERE_LIGNE = {
  rejoindre:
    'Je rejoins ce cercle pour organiser des trajets d’enfants dans un esprit d’entraide entre familles, sans contrepartie financière.',
  creer:
    'Je crée ce cercle pour organiser des trajets d’enfants dans un esprit d’entraide entre familles, sans contrepartie financière. J’en deviens responsable : j’accepte ou je refuse les familles qui demandent à entrer, et je veille au respect de ce pacte.',
}
const PACT_TEXT = [
  'Je m’engage à respecter les horaires convenus, à prévenir au plus tôt en cas d’imprévu, et à ne confier un enfant qu’aux adultes convenus.',
  'Je respecte les règles de sécurité en voiture : sièges et rehausseurs adaptés, ceinture pour chacun.',
  'Ce que j’apprends des familles du cercle reste dans le cercle : je ne partage ni coordonnées, ni informations sur les enfants à l’extérieur.',
  'Je préviens un administrateur du cercle en cas de difficulté ou de situation anormale impliquant un enfant.',
]

interface Membership {
  id: string
  hub_id: string
  is_admin: boolean
  validated_at: string | null
  hubs: {
    id: string
    name: string
    kind: HubKind
    status: HubStatus
    municipality: string
  } | null
}

interface Acceptance {
  hub_id: string
  pact_version: string
}

// Profils côté hub : UNIQUEMENT via le RPC hub_member_profiles (0008).
// Jamais de lecture directe de la table users dans un contexte hub :
// une policy RLS filtre les lignes, pas les colonnes.
interface HubMemberProfile {
  user_id: string
  first_name: string
  last_name: string | null
  is_admin: boolean
  validated_at: string | null
}

// Ligne de hub_trips_view : le SEUL chemin de lecture des trajets côté
// hub. Ni note privée, ni prénom d'enfant, ni contact — children_count
// est un compte, pas une liste.
interface HubTripRow {
  id: string | null
  direction: Database['public']['Enums']['trip_direction'] | null
  status: Database['public']['Enums']['trip_status'] | null
  scheduled_at: string | null
  origin_label: string | null
  destination_label: string | null
  meeting_point_id: string | null
  seats_available: number | null
  driver_id: string | null
  driver_first_name: string | null
  children_count: number | null
}

// Meeting Points (Doc1 §12.1) : des lieux publics de rendez-vous, pas
// des domiciles. Photos dans le bucket privé meeting-point-photos,
// chemin {hub_id}/{meeting_point_id}.{ext}, URL signée de courte durée.
interface MeetingPoint {
  id: string
  label: string
  description: string | null
  photo_url: string | null
  is_default: boolean
}

const MP_PHOTO_BUCKET = 'meeting-point-photos'
const MP_SIGNED_URL_TTL_SECONDS = 3600

function formatTripDate(iso: string): string {
  return new Date(iso).toLocaleString('fr-BE', {
    timeZone: 'Europe/Brussels',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// ---------------------------------------------------------------------
// Matching « Macarons » sans distance (Doc1 §7 partiel) : les lieux
// sont des libellés texte, la dimension distance est inapplicable.
// Dimensions retenues : même jour, fenêtre horaire, correspondance de
// libellé, même hub. Le matching PROPOSE, il n'assigne jamais
// (interdit n°4) : aucune demande créée, aucune place réservée.
// Fenêtre alignée sur hub_trip_matching_needs_count (0012).
// ---------------------------------------------------------------------
const MATCH_WINDOW_MINUTES = 90

function brusselsDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', {
    timeZone: 'Europe/Brussels',
  })
}

function brusselsTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('fr-BE', {
    timeZone: 'Europe/Brussels',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// Trajet non couvert de MON foyer : le besoin auquel une suggestion
// répond. Lecture directe de trips légitime (cercle intime).
interface MyNeed {
  id: string
  direction: Database['public']['Enums']['trip_direction']
  scheduled_at: string
  origin_label: string | null
  destination_label: string | null
}

interface Suggestion {
  trip: HubTripRow
  need: MyNeed
  delta: number
  match: 'identique' | 'similaire'
}

function compareSuggestions(a: Suggestion, b: Suggestion): number {
  // 1. Correspondance de lieu (identique avant similaire),
  // 2. écart de temps croissant.
  // Signal secondaire Mooves (Note d'arbitrage §5.5) : il ne peut que
  // départager deux suggestions COMPARABLES, jamais filtrer ni masquer.
  // Pour un même demandeur, son niveau de contribution est constant :
  // à compatibilité égale l'ordre reste chronologique. Aucun chiffre
  // de Mooves n'apparaît nulle part.
  if (a.match !== b.match) return a.match === 'identique' ? -1 : 1
  if (a.delta !== b.delta) return a.delta - b.delta
  return (a.trip.scheduled_at ?? '').localeCompare(b.trip.scheduled_at ?? '')
}

// Trois points d'explication, pas de score chiffré affiché.
function suggestionReasons(s: Suggestion): Array<string> {
  const placeTrip =
    s.trip.direction === 'aller'
      ? s.trip.destination_label
      : s.trip.origin_label
  const placeNeed =
    s.trip.direction === 'aller'
      ? s.need.destination_label
      : s.need.origin_label
  const kind = s.trip.direction === 'aller' ? 'Destination' : 'Lieu de départ'
  return [
    `Même jour que votre trajet non couvert : départ à ${brusselsTime(s.trip.scheduled_at ?? s.need.scheduled_at)}, votre besoin à ${brusselsTime(s.need.scheduled_at)}`,
    s.match === 'identique'
      ? `${kind} identique : « ${placeTrip} »`
      : `${kind} proche : « ${placeTrip} » et « ${placeNeed} »`,
    s.delta === 0
      ? 'Aucun écart d’horaire avec votre besoin'
      : `Écart de ${s.delta} minute${s.delta > 1 ? 's' : ''} par rapport à votre besoin`,
  ]
}

interface HubDetailData {
  id: string
  name: string
  kind: HubKind
  status: HubStatus
  join_code: string
  place_label: string
  municipality: string
}

function memberDisplayName(row: HubMemberProfile): string {
  return `${row.first_name}${row.last_name ? ` ${row.last_name}` : ''}`
}

// Code court lisible : 3 lettres + 3 chiffres, sans caractères ambigus.
function generateJoinCode(): string {
  const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ'
  const digits = '23456789'
  const random = new Uint32Array(6)
  crypto.getRandomValues(random)
  let code = ''
  for (let i = 0; i < 3; i++) code += letters[random[i] % letters.length]
  for (let i = 3; i < 6; i++) code += digits[random[i] % digits.length]
  return code
}

export const Route = createFileRoute('/_authed/hubs')({
  // Lot 2 (étape 2) : « Chercher une place » arrive ici pour UN trajet
  // précis du foyer (?trajet=…), pas sur la simple liste des cercles.
  validateSearch: (search: Record<string, unknown>): { trajet?: string } =>
    typeof search.trajet === 'string' && /^[0-9a-f-]{36}$/i.test(search.trajet)
      ? { trajet: search.trajet }
      : {},
  component: HubsPage,
})

function HubsPage() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const { trajet } = Route.useSearch()

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [householdId, setHouseholdId] = useState<string | null>(null)
  const [memberships, setMemberships] = useState<Array<Membership>>([])
  const [acceptances, setAcceptances] = useState<Array<Acceptance>>([])
  const [selectedHubId, setSelectedHubId] = useState<string | null>(null)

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

    const [membershipsResult, acceptancesResult] = await Promise.all([
      supabase
        .from('hub_members')
        .select(
          'id, hub_id, is_admin, validated_at, hubs(id, name, kind, status, municipality)',
        )
        .eq('user_id', userId)
        .order('joined_at'),
      supabase
        .from('hub_pact_acceptances')
        .select('hub_id, pact_version')
        .eq('user_id', userId),
    ])

    const firstError = membershipsResult.error ?? acceptancesResult.error
    if (firstError || !membershipsResult.data || !acceptancesResult.data) {
      setLoadError(messageErreur(firstError))
      setLoading(false)
      return
    }

    setHouseholdId(membership.household_id)
    setMemberships(membershipsResult.data)
    setAcceptances(acceptancesResult.data)
    setLoading(false)
  }, [userId])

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

  if (!householdId || !userId) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-sm island-shell rounded-3xl p-8">
          <h1 className="display-title text-2xl font-semibold">
            Mes cercles de confiance
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            Vous devez d’abord créer ou rejoindre un foyer avant de participer à
            un cercle.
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

  const validated = memberships.filter((m) => m.validated_at && m.hubs)
  const pending = memberships.filter((m) => !m.validated_at)
  // Recherche pour un trajet : le premier cercle s'ouvre de lui-même.
  const selectedMembership =
    validated.find((m) => m.hub_id === selectedHubId) ??
    (trajet && selectedHubId === null ? (validated[0] ?? null) : null)
  const selectedHasPact = acceptances.some(
    (a) =>
      a.hub_id === selectedMembership?.hub_id &&
      a.pact_version === PACT_VERSION,
  )

  return (
    <main className="min-h-screen px-4 py-8">
      <div className="mx-auto w-full max-w-lg space-y-5">
        {/* Retours de Stéphane du 27/12 : « Chercher une place » a son
            écran à lui. La place cherchée en haut, les trajets possibles,
            puis « Un peu plus loin ? » et WhatsApp. La gestion du cercle
            (code, membres, modération, points de rendez-vous) reste sur
            Mes cercles. */}
        {trajet ? (
          <TitreEcran
            titre="Chercher une place"
            sousTitre="Les trajets des familles de vos cercles qui peuvent emmener votre enfant."
            action={<BoutonVocal />}
          />
        ) : (
          <TitreEcran
            titre="Mes cercles de confiance"
            sousTitre="Un cercle de confiance relie plusieurs familles autour d’une école, d’un club ou d’un quartier pour organiser les trajets ensemble."
            action={<BoutonVocal />}
          />
        )}
        {/* « Trouver quelqu'un » (0070) : les besoins publiés par les
            familles des cercles, avec « Je peux » / « Pas cette fois ». */}
        {!trajet && <DemandesDesFamilles />}
        {trajet && validated.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-gray-600">Chercher dans :</span>
            {validated.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedHubId(m.hub_id)}
                aria-pressed={selectedMembership?.hub_id === m.hub_id}
                className={`rounded-full border-[1.5px] px-3 py-1 font-semibold ${
                  selectedMembership?.hub_id === m.hub_id
                    ? 'border-[var(--forest)] bg-[var(--forest)] text-white'
                    : 'border-[var(--bordure)] bg-[var(--carte)] text-[var(--forest)]'
                }`}
              >
                {m.hubs?.name}
              </button>
            ))}
          </div>
        )}
        {!trajet && validated.length === 0 && (
          <IllustrationPicto picto={PictoCercle} teinte="lavande" />
        )}

        {!trajet && validated.length > 0 && (
          <section aria-labelledby="mes-hubs" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 id="mes-hubs" className="font-bold text-[var(--forest)]">
                Mes cercles
              </h2>
              {/* Retour du 30/12, G5 : bouton permanent. */}
              <Link
                to="/inviter"
                search={{ cercle: selectedMembership?.hub_id }}
                className="btn-ghost px-3 py-1 text-sm font-semibold no-underline"
              >
                Inviter des parents
              </Link>
            </div>
            <ul className="space-y-3">
              {validated.map((m) => (
                <li key={m.id}>
                  <LigneBouton
                    onClick={() =>
                      setSelectedHubId(
                        selectedMembership?.hub_id === m.hub_id ? '' : m.hub_id,
                      )
                    }
                    actif={selectedMembership?.hub_id === m.hub_id}
                    icone={m.hubs?.kind === 'quartier' ? House : Users}
                    teinte={
                      selectedMembership?.hub_id === m.hub_id
                        ? 'blanc'
                        : 'creme'
                    }
                    titre={m.hubs?.name}
                    sousTitre={`${m.hubs ? KIND_LABELS[m.hubs.kind] : ''} · ${m.hubs?.municipality ?? ''}${m.is_admin ? ' · Admin' : ''}`}
                    droite={
                      <Etiquette>
                        {m.hubs ? STATUS_LABELS[m.hubs.status] : ''}
                      </Etiquette>
                    }
                  />
                </li>
              ))}
            </ul>
          </section>
        )}

        {!trajet && pending.length > 0 && (
          <section aria-labelledby="hubs-attente" className="space-y-3">
            <h2 id="hubs-attente" className="font-bold text-[var(--forest)]">
              Mes demandes d’adhésion
            </h2>
            <ul className="space-y-3">
              {pending.map((m) => (
                <li key={m.id}>
                  <LigneCarte
                    icone={Clock3}
                    titre={m.hubs?.name ?? 'Cercle demandé'}
                    sousTitre="Un responsable du cercle doit valider votre demande."
                    statut="attente"
                  />
                </li>
              ))}
            </ul>
          </section>
        )}

        {selectedMembership &&
          (selectedHasPact ? (
            <HubDetail
              key={selectedMembership.hub_id}
              hubId={selectedMembership.hub_id}
              isAdmin={selectedMembership.is_admin}
              userId={userId}
              householdId={householdId}
              trajetCible={trajet}
            />
          ) : (
            <PactGate
              hubId={selectedMembership.hub_id}
              userId={userId}
              hubName={selectedMembership.hubs?.name ?? 'ce cercle'}
              onAccepted={() => void load()}
            />
          ))}

        {trajet ? (
          <Link
            to="/hubs"
            className="inline-block text-sm font-semibold text-[var(--turquoise-deep)] underline"
          >
            Voir mes cercles (membres, code, points de rendez-vous)
          </Link>
        ) : (
          <>
            <JoinHubForm
              userId={userId}
              householdId={householdId}
              alreadyMemberHubIds={memberships.map((m) => m.hub_id)}
              onJoined={() => void load()}
            />

            <CreateHubForm
              userId={userId}
              householdId={householdId}
              onCreated={(hubId) => {
                setSelectedHubId(hubId)
                void load()
              }}
            />
          </>
        )}
      </div>
    </main>
  )
}

function PactText({ geste = 'rejoindre' }: { geste?: 'rejoindre' | 'creer' }) {
  return (
    <ul className="mt-3 space-y-2 rounded-2xl border border-[var(--bordure)] bg-[var(--creme)] p-4 text-sm text-gray-700">
      <li>• {PACT_PREMIERE_LIGNE[geste]}</li>
      {PACT_TEXT.map((line, i) => (
        <li key={i}>• {line}</li>
      ))}
      <li className="text-xs text-gray-500">
        Pacte du cercle, version {PACT_VERSION}
      </li>
    </ul>
  )
}

// Gate : membre validé mais pacte (version courante) non accepté.
function PactGate({
  hubId,
  userId,
  hubName,
  onAccepted,
}: {
  hubId: string
  userId: string
  hubName: string
  onAccepted: () => void
}) {
  const [accepted, setAccepted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleAccept() {
    setError(null)
    setSubmitting(true)

    const { error: insertError } = await supabase
      .from('hub_pact_acceptances')
      .insert({ hub_id: hubId, user_id: userId, pact_version: PACT_VERSION })

    if (insertError) {
      setError(messageErreur(insertError))
      setSubmitting(false)
      return
    }

    onAccepted()
  }

  return (
    <section className="island-shell rounded-3xl p-5">
      <h2 className="display-title text-xl">Le Pacte du cercle — {hubName}</h2>
      <p className="mt-2 text-sm text-gray-600">
        Pour accéder à ce cercle, vous devez d’abord accepter son pacte.
      </p>
      <PactText />
      <label className="mt-4 flex items-start gap-2 text-sm text-gray-700">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(e) => setAccepted(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
        />
        J’ai lu le Pacte du cercle et je m’engage à le respecter.
      </label>
      {error && (
        <p className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={!accepted || submitting}
        onClick={() => void handleAccept()}
        className="mt-4 w-full btn-lagoon px-4 py-2.5 text-sm font-semibold"
      >
        {submitting ? 'Enregistrement…' : 'Accepter le pacte'}
      </button>
    </section>
  )
}

function HubDetail({
  hubId,
  isAdmin,
  userId,
  householdId,
  trajetCible,
}: {
  hubId: string
  isAdmin: boolean
  userId: string
  householdId: string
  trajetCible?: string
}) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [hub, setHub] = useState<HubDetailData | null>(null)
  const [members, setMembers] = useState<Array<HubMemberProfile>>([])
  const [openTrips, setOpenTrips] = useState<Array<HubTripRow>>([])
  const [myNeeds, setMyNeeds] = useState<Array<MyNeed>>([])
  const [myUserIds, setMyUserIds] = useState<Array<string>>([])
  const [myChildren, setMyChildren] = useState<
    Array<{ id: string; first_name: string }>
  >([])
  const [meetingPoints, setMeetingPoints] = useState<Array<MeetingPoint>>([])
  const [mpPhotoUrls, setMpPhotoUrls] = useState<Record<string, string>>({})
  const [conciergeSettings, setConciergeSettings] = useState<ConciergeSettings>(
    {},
  )
  const [lastPublishedAt, setLastPublishedAt] = useState<string | null>(null)
  // Tests du 25/12 : sur une offre déjà demandée ou réservée, le bouton
  // dit où on en est au lieu de « Demander une place ».
  const [mesDemandes, setMesDemandes] = useState<
    Map<string, { id: string; status: string }>
  >(new Map())
  const [onglet, setOnglet] = useState<'familles' | 'carte' | 'activites'>(
    () => (trajetCible ? 'activites' : 'familles'),
  )

  const load = useCallback(async () => {
    setError(null)

    const [
      hubResult,
      membersResult,
      openTripsResult,
      myNeedsResult,
      myMembersResult,
      myChildrenResult,
      meetingPointsResult,
      settingsResult,
      lastPublishedResult,
    ] = await Promise.all([
      supabase
        .from('hubs')
        .select('id, name, kind, status, join_code, place_label, municipality')
        .eq('id', hubId)
        .single(),
      supabase.rpc('hub_member_profiles', { p_hub: hubId }),
      // Interdit n°9 : côté hub, les trajets se lisent EXCLUSIVEMENT via
      // hub_trips_view. Jamais de select direct sur trips ici.
      supabase
        .from('hub_trips_view')
        .select(
          'id, direction, status, scheduled_at, origin_label, destination_label, meeting_point_id, seats_available, driver_id, driver_first_name, children_count',
        )
        .eq('hub_id', hubId)
        .eq('status', 'couvert_ouvert')
        .gt('scheduled_at', new Date().toISOString())
        .order('scheduled_at'),
      // Mes propres trajets non couverts (cercle intime, lecture
      // directe légitime) : les besoins que les suggestions comparent.
      supabase
        .from('trips')
        .select('id, direction, scheduled_at, origin_label, destination_label')
        .eq('household_id', householdId)
        .eq('status', 'non_couvert')
        .gt('scheduled_at', new Date().toISOString())
        .order('scheduled_at'),
      supabase
        .from('household_members')
        .select('user_id')
        .eq('household_id', householdId),
      supabase
        .from('children')
        .select('id, first_name')
        .eq('household_id', householdId)
        .order('created_at'),
      supabase
        .from('meeting_points')
        .select('id, label, description, photo_url, is_default')
        .eq('hub_id', hubId)
        .order('created_at'),
      fetchConciergeSettings(),
      // Concierge : dernier trajet publié du hub (passé ou à venir),
      // toujours via hub_trips_view (interdit n°9).
      supabase
        .from('hub_trips_view')
        .select('scheduled_at')
        .eq('hub_id', hubId)
        .order('scheduled_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ])

    const firstError =
      hubResult.error ??
      membersResult.error ??
      openTripsResult.error ??
      myNeedsResult.error ??
      myMembersResult.error ??
      myChildrenResult.error ??
      meetingPointsResult.error
    if (
      firstError ||
      !hubResult.data ||
      !membersResult.data ||
      !openTripsResult.data ||
      !myNeedsResult.data ||
      !myMembersResult.data ||
      !myChildrenResult.data ||
      !meetingPointsResult.data
    ) {
      setError(messageErreur(firstError))
      setLoading(false)
      return
    }

    // URLs signées de courte durée pour les photos des points de
    // rendez-vous (bucket privé, pas de donnée enfant).
    const withPhoto = meetingPointsResult.data.filter((mp) => mp.photo_url)
    const mpUrls: Record<string, string> = {}
    if (withPhoto.length > 0) {
      const { data: signed } = await supabase.storage
        .from(MP_PHOTO_BUCKET)
        .createSignedUrls(
          withPhoto.map((mp) => mp.photo_url as string),
          MP_SIGNED_URL_TTL_SECONDS,
        )
      signed?.forEach((entry, index) => {
        if (entry.signedUrl) {
          mpUrls[withPhoto[index].id] = entry.signedUrl
        }
      })
    }

    const idsOuverts = openTripsResult.data
      .map((t) => t.id)
      .filter((x): x is string => Boolean(x))
    const demandes = new Map<string, { id: string; status: string }>()
    if (idsOuverts.length > 0) {
      const { data: reqs } = await supabase
        .from('trip_requests')
        .select('id, trip_id, status')
        .eq('requester_household_id', householdId)
        .in('status', ['en_attente', 'en_discussion', 'accepte'])
        .in('trip_id', idsOuverts)
      for (const r of reqs ?? []) {
        const d = demandes.get(r.trip_id)
        if (!d || r.status === 'accepte') demandes.set(r.trip_id, r)
      }
    }
    setMesDemandes(demandes)

    setHub(hubResult.data)
    setMeetingPoints(meetingPointsResult.data)
    setMpPhotoUrls(mpUrls)
    setConciergeSettings(settingsResult)
    setLastPublishedAt(lastPublishedResult.data?.scheduled_at ?? null)
    setMembers(membersResult.data)
    setOpenTrips(openTripsResult.data)
    setMyNeeds(myNeedsResult.data)
    setMyUserIds(myMembersResult.data.map((m) => m.user_id))
    setMyChildren(myChildrenResult.data)
    setLoading(false)
  }, [hubId, householdId])

  useEffect(() => {
    void load()
  }, [load])

  if (loading) {
    return (
      <div className="rounded-3xl p-5">
        <p className="text-sm text-gray-500">Chargement du cercle…</p>
      </div>
    )
  }

  if (error || !hub) {
    return (
      <div className="rounded-3xl p-5">
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
          {error ?? 'Cercle introuvable'}
        </p>
      </div>
    )
  }

  const validatedMembers = members.filter((m) => m.validated_at)
  const pendingMembers = members.filter((m) => !m.validated_at)

  // Concierge (étape 9) : détections en lecture, suggestions aux
  // admins. Rien d'automatique au-delà de l'affichage — le Concierge
  // n'invite personne, ne publie rien, n'exclut personne.
  const soloStagnant =
    isAdmin &&
    hubSoloIsStagnant(
      hub.status,
      validatedMembers.flatMap((m) => (m.validated_at ? [m.validated_at] : [])),
      conciergeSettings.concierge_hub_solo_weeks,
      new Date(),
    )
  const inactiveWeeks = conciergeSettings.concierge_hub_inactive_weeks
  const hubInactive =
    isAdmin &&
    hub.status !== 'solo' &&
    inactiveWeeks !== undefined &&
    (!lastPublishedAt ||
      new Date(lastPublishedAt).getTime() <
        Date.now() - inactiveWeeks * 7 * 24 * 3_600_000)

  const mpLabelById = new Map(meetingPoints.map((mp) => [mp.id, mp.label]))

  // « Par les autres familles » : les trajets de mon propre foyer
  // (conducteur dans mon foyer) sont exclus.
  const otherTrips = openTrips.filter(
    (t) => !t.driver_id || !myUserIds.includes(t.driver_id),
  )

  // Lot 2 : recherche pour un trajet précis, si c'est bien un besoin du foyer.
  const besoinCible = trajetCible
    ? (myNeeds.find((n) => n.id === trajetCible) ?? null)
    : null
  const besoins = besoinCible ? [besoinCible] : myNeeds

  // Suggestions : meilleur besoin du foyer pour chaque trajet ouvert.
  const suggestions: Array<Suggestion> = []
  for (const t of otherTrips) {
    if (!t.scheduled_at || !t.direction) continue
    let best: Suggestion | null = null
    for (const need of besoins) {
      if (need.direction !== t.direction) continue
      if (brusselsDay(need.scheduled_at) !== brusselsDay(t.scheduled_at)) {
        continue
      }
      const delta = Math.round(
        Math.abs(
          new Date(t.scheduled_at).getTime() -
            new Date(need.scheduled_at).getTime(),
        ) / 60000,
      )
      if (delta > MATCH_WINDOW_MINUTES) continue
      const match = labelMatch(
        t.direction === 'aller' ? t.destination_label : t.origin_label,
        t.direction === 'aller' ? need.destination_label : need.origin_label,
      )
      if (!match) continue
      const candidate: Suggestion = { trip: t, need, delta, match }
      if (!best || compareSuggestions(candidate, best) < 0) best = candidate
    }
    if (best) suggestions.push(best)
  }
  suggestions.sort(compareSuggestions)

  const titreSection = 'mt-7 text-lg font-bold text-[var(--forest)]'

  const carteSuggestion = (s: Suggestion) => (
    <HubTripCard
      key={`suggestion-${s.trip.id}`}
      trip={s.trip}
      hubName={hub.name}
      userId={userId}
      householdId={householdId}
      myChildren={myChildren}
      meetingPointLabel={
        s.trip.meeting_point_id
          ? mpLabelById.get(s.trip.meeting_point_id)
          : undefined
      }
      reasons={suggestionReasons(s)}
      existante={s.trip.id ? mesDemandes.get(s.trip.id) : undefined}
      onRequested={load}
    />
  )

  // Écran « Chercher une place » (retours du 27/12) : seulement ce qui
  // sert à trouver la place, dans l'ordre du parent.
  if (besoinCible) {
    const autres = otherTrips.filter(
      (t) => !suggestions.some((s) => s.trip.id === t.id),
    )
    return (
      <div className="space-y-4">
        <LigneCarte
          actif
          icone={Bell}
          teinte="blanc"
          titre={`Place cherchée : ${formatTripDate(besoinCible.scheduled_at)} · ${besoinCible.direction === 'aller' ? 'aller' : 'retour'}`}
          sousTitre={`Dans ${hub.name}. ${
            suggestions.length > 0
              ? 'Ces trajets correspondent.'
              : 'Aucun trajet ne va au même endroit pour l’instant.'
          }`}
          statut="info"
          libelleStatut="information"
        />

        {suggestions.length > 0 && (
          <>
            <h3 className={titreSection}>Trajets possibles</h3>
            <p className="-mt-2 text-sm text-gray-600">
              Rien n’est réservé automatiquement : vous demandez, le conducteur
              choisit d’accepter.
            </p>
            <ul className="space-y-6 pt-2">
              {suggestions.map(carteSuggestion)}
            </ul>
          </>
        )}

        {suggestions.length === 0 && (
          <SurLeChemin
            tripId={besoinCible.id}
            heure={besoinCible.scheduled_at}
            titreSection={titreSection}
            userId={userId}
            householdId={householdId}
            myChildren={myChildren}
            mpLabelById={mpLabelById}
            mesDemandes={mesDemandes}
            onRequested={load}
          />
        )}
        {suggestions.length === 0 && (
          <UnPeuPlusLoin
            tripId={besoinCible.id}
            titreSection={titreSection}
            userId={userId}
            householdId={householdId}
            myChildren={myChildren}
            mpLabelById={mpLabelById}
            mesDemandes={mesDemandes}
            onRequested={load}
          />
        )}

        <PartagerDemande
          key={besoinCible.id}
          hubId={hub.id}
          hubName={hub.name}
          joinCode={hub.join_code}
          need={besoinCible}
          ouvertParDefaut={suggestions.length === 0}
        />

        {autres.length > 0 && (
          <details className="rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4">
            <summary className="cursor-pointer font-bold text-[var(--forest)]">
              Les autres trajets ouverts du cercle ({autres.length})
            </summary>
            <ul className="mt-4 space-y-6">
              {autres.map((t) => (
                <HubTripCard
                  key={t.id}
                  trip={t}
                  hubName={hub.name}
                  userId={userId}
                  householdId={householdId}
                  myChildren={myChildren}
                  meetingPointLabel={
                    t.meeting_point_id
                      ? mpLabelById.get(t.meeting_point_id)
                      : undefined
                  }
                  existante={t.id ? mesDemandes.get(t.id) : undefined}
                  onRequested={load}
                />
              ))}
            </ul>
          </details>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <CarteVedette etiquette={KIND_LABELS[hub.kind]} teinteEtiquette="menthe">
        <div className="flex items-center gap-4">
          <Pastille icone={Users} teinte="peche" taille="lg" />
          <div className="min-w-0 flex-1 border-l-2 border-[var(--forest)]/40 pl-4">
            <h2 className="display-title text-2xl leading-tight">{hub.name}</h2>
            <p className="mt-1 text-sm text-gray-600">
              {hub.place_label} · {hub.municipality}
            </p>
            <Etiquette
              teinte={hub.status === 'solo' ? 'soleil' : 'menthe'}
              className="mt-2"
            >
              {STATUS_LABELS[hub.status]}
            </Etiquette>
          </div>
        </div>
      </CarteVedette>

      <LigneCarte
        actif
        icone={Users}
        teinte="blanc"
        titre={`${validatedMembers.length} membre${
          validatedMembers.length > 1 ? 's' : ''
        } validé${validatedMembers.length > 1 ? 's' : ''}`}
        statut="info"
        libelleStatut="information"
      />

      {/* « En démarrage » ne disait pas ce qu'il implique, et un
          responsable pouvait craindre une limitation. Il n'y en a
          aucune : l'interdit 8 garantit toutes les fonctions dès le
          premier jour (retour du porteur, 30/10/2026). */}
      {hub.status === 'solo' && (
        <p className="text-sm text-gray-600">
          « En démarrage » veut dire que le groupe compte encore peu de
          familles. Rien n'est limité : vous pouvez dès maintenant publier des
          trajets, offrir des places et en demander.
          {isAdmin
            ? ' La chose la plus utile à faire est d’inviter une famille avec le lien ci-dessous.'
            : ''}
        </p>
      )}

      {isAdmin && (
        <ShareInvitation hubName={hub.name} joinCode={hub.join_code} />
      )}

      {soloStagnant && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-medium">
            Votre cercle est en démarrage depuis un moment sans nouvelle
            famille.
          </p>
          <p className="mt-1">
            Quelques invitations suffisent souvent à le faire décoller :
            partagez le code{' '}
            <span className="font-mono font-semibold tracking-widest">
              {hub.join_code}
            </span>{' '}
            aux familles de l’école, du club ou du quartier.
          </p>
        </div>
      )}

      {hubInactive && (
        <div className="rounded-2xl border border-[var(--turquoise)] bg-[var(--menthe)] p-4 text-sm text-[var(--forest)]">
          <p className="font-medium">
            Aucun trajet n’a été proposé dans ce cercle depuis plusieurs
            semaines.
          </p>
          <p className="mt-1">
            Proposer des places sur un prochain trajet relance la dynamique :
            les autres familles voient que le cercle vit et osent proposer à
            leur tour.
          </p>
        </div>
      )}

      {/* C3 (retour du 30/12) : trois onglets, mêmes contenus qu'avant. */}
      <div
        role="tablist"
        aria-label="Contenu du cercle"
        className="flex gap-1 rounded-full border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-1"
      >
        {(
          [
            ['familles', 'Familles'],
            ['carte', 'Carte'],
            ['activites', 'Activités'],
          ] as const
        ).map(([v, libelle]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={onglet === v}
            onClick={() => setOnglet(v)}
            className={`flex-1 rounded-full px-3 py-1.5 text-sm ${
              onglet === v
                ? 'btn-lagoon font-semibold'
                : 'font-medium text-[var(--forest)]'
            }`}
          >
            {libelle}
          </button>
        ))}
      </div>

      {onglet === 'carte' && (
        <>
          <CarteCercle hubId={hubId} />
          <MeetingPointsSection
            hubId={hubId}
            hubKind={hub.kind}
            isAdmin={isAdmin}
            householdId={householdId}
            photoUrls={mpPhotoUrls}
            onChanged={load}
          />
        </>
      )}

      {onglet === 'familles' && (
        <>
          <h3 className={titreSection}>Membres</h3>
          <ul className="space-y-3">
            {validatedMembers.map((m) => (
              <ValidatedMemberRow
                key={m.user_id}
                hubId={hubId}
                member={m}
                canRemove={isAdmin && m.user_id !== userId && !m.is_admin}
                canChangeRole={isAdmin && m.user_id !== userId}
                onChanged={load}
              />
            ))}
          </ul>

          {isAdmin && pendingMembers.length > 0 && (
            <>
              <h3 className={titreSection}>Demandes d’adhésion à traiter</h3>
              <ul className="space-y-3">
                {pendingMembers.map((m) => (
                  <PendingMemberRow
                    key={m.user_id}
                    hubId={hubId}
                    member={m}
                    onChanged={load}
                  />
                ))}
              </ul>
            </>
          )}

          {isAdmin && (
            <ModerationHub hubId={hubId} membres={validatedMembers} />
          )}
          {isAdmin && <RelierCercles hubId={hubId} />}
        </>
      )}

      {onglet === 'activites' && (
        <>
          {suggestions.length > 0 && (
            <>
              <h3 className={titreSection}>Suggestions pour votre foyer</h3>
              <p className="-mt-2 text-sm text-gray-600">
                Ces trajets correspondent à un besoin réel de votre foyer. Rien
                n’est réservé automatiquement : vous choisissez de demander, le
                conducteur choisit d’accepter.
              </p>
              <ul className="space-y-6 pt-2">
                {suggestions.map(carteSuggestion)}
              </ul>
            </>
          )}

          {/* Document unique (C) : « Personne n'est disponible » seulement
          quand aucun trajet n'est ouvert dans le cercle, jamais au-dessus
          d'un trajet ouvert ou attribué. */}
          {suggestions.length === 0 &&
            otherTrips.length === 0 &&
            myNeeds[0] && (
              <PartagerDemande
                key={myNeeds[0].id}
                hubId={hub.id}
                hubName={hub.name}
                joinCode={hub.join_code}
                need={myNeeds[0]}
              />
            )}

          <h3 className={titreSection}>Trajets ouverts des autres familles</h3>
          {otherTrips.length === 0 ? (
            <div className="space-y-3">
              <LigneCarte
                icone={Info}
                teinte="blanc"
                titre="Aucun trajet ouvert pour le moment."
                sousTitre="Ce n’est pas un échec : votre besoin reste dans votre calendrier et vous pourrez y revenir."
                statut="info"
                libelleStatut="information"
              />
              <p className="text-sm text-gray-600">
                Pistes : publiez vous-même votre trajet en indiquant que vous
                cherchez de l’aide, ajustez l’horaire de votre activité, ou
                parlez-en au responsable du cercle. La destination n’est jamais
                changée à votre place.
              </p>
              <Link
                to="/semaine"
                className="inline-block font-semibold text-[var(--turquoise-deep)] underline"
              >
                Revenir à mon calendrier
              </Link>
            </div>
          ) : (
            <ul className="space-y-6 pt-2">
              {otherTrips.map((t) => (
                <HubTripCard
                  key={t.id}
                  trip={t}
                  hubName={hub.name}
                  userId={userId}
                  householdId={householdId}
                  myChildren={myChildren}
                  meetingPointLabel={
                    t.meeting_point_id
                      ? mpLabelById.get(t.meeting_point_id)
                      : undefined
                  }
                  existante={t.id ? mesDemandes.get(t.id) : undefined}
                  onRequested={load}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

// Lot 16 : élargissement par un intermédiaire, toujours proposé avant
// d'être affiché.
function UnPeuPlusLoin({
  tripId,
  titreSection,
  userId,
  householdId,
  myChildren,
  mpLabelById,
  mesDemandes,
  onRequested,
}: {
  tripId: string
  titreSection: string
  userId: string
  householdId: string
  myChildren: Array<{ id: string; first_name: string }>
  mpLabelById: Map<string, string>
  mesDemandes: Map<string, { id: string; status: string }>
  onRequested: () => void
}) {
  const [choix, setChoix] = useState<'attente' | 'oui' | 'non'>('attente')
  const { liste, charge } = usePlusLoin(tripId, choix === 'oui')
  if (choix === 'non') return null
  if (choix === 'attente') {
    return (
      <section className="rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 text-sm text-[var(--forest)]">
        <h3 className="font-bold">Un peu plus loin ?</h3>
        <p className="mt-1">
          Voulez-vous voir les familles un peu plus loin, reliées par quelqu’un
          que vous connaissez ?
        </p>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => setChoix('oui')}
            className="btn-lagoon px-4 py-2 text-sm font-semibold"
          >
            Oui, montrer
          </button>
          <button
            type="button"
            onClick={() => setChoix('non')}
            className="px-4 py-2 text-sm font-semibold underline"
          >
            Non merci
          </button>
        </div>
      </section>
    )
  }
  if (!charge) return null
  if (liste.length === 0) {
    return (
      <p className="text-sm text-gray-600">
        Personne un peu plus loin pour l’instant. Pour voir des familles
        proches, indiquez votre zone de départ dans Mon foyer.
      </p>
    )
  }
  return (
    <>
      <h3 className={titreSection}>Un peu plus loin</h3>
      <p className="-mt-2 text-sm text-gray-600">
        Reliées par quelqu’un que vous connaissez. Il rassure, il ne garantit
        rien : vous demandez, le conducteur choisit.
      </p>
      <ul className="space-y-6 pt-2">
        {liste.map((p) => (
          <li key={`loin-${p.id}`} className="list-none">
            <ul>
              <HubTripCard
                trip={p}
                hubName={p.common_hub_name}
                badge={lienIntermediaire(p)}
                userId={userId}
                householdId={householdId}
                myChildren={myChildren}
                meetingPointLabel={
                  p.meeting_point_id
                    ? mpLabelById.get(p.meeting_point_id)
                    : undefined
                }
                reasons={[
                  `${p.driver_first_name} · ${p.distance_km} km`,
                  `${p.intermediary_first_name} fait le lien, membre de votre cercle ${p.common_hub_name}`,
                ]}
                existante={mesDemandes.get(p.id)}
                onRequested={onRequested}
              />
            </ul>
            <EcrireIntermediaire p={p} />
          </li>
        ))}
      </ul>
    </>
  )
}

function SurLeChemin({
  tripId,
  heure,
  titreSection,
  userId,
  householdId,
  myChildren,
  mpLabelById,
  mesDemandes,
  onRequested,
}: {
  tripId: string
  heure: string
  titreSection: string
  userId: string
  householdId: string
  myChildren: Array<{ id: string; first_name: string }>
  mpLabelById: Map<string, string>
  mesDemandes: Map<string, { id: string; status: string }>
  onRequested: () => void
}) {
  const pistesChemin = usePistesChemin(tripId, heure)
  if (pistesChemin.length === 0) return null
  return (
    <>
      <h3 className={titreSection}>Sur le chemin</h3>
      <p className="-mt-2 text-sm text-gray-600">
        Ces trajets ne vont pas exactement au même endroit, mais passent près, à
        une heure proche. Rien n’est réservé : vous demandez, le conducteur
        choisit.
      </p>
      <ul className="space-y-6 pt-2">
        {pistesChemin.map(({ candidat: c, piste }) => (
          <HubTripCard
            key={`chemin-${c.id}`}
            trip={c}
            hubName={c.hub_name}
            userId={userId}
            householdId={householdId}
            myChildren={myChildren}
            meetingPointLabel={
              c.meeting_point_id
                ? mpLabelById.get(c.meeting_point_id)
                : undefined
            }
            reasons={[piste.phrase]}
            existante={mesDemandes.get(c.id)}
            onRequested={onRequested}
          />
        ))}
      </ul>
    </>
  )
}

function HubTripCard({
  trip,
  hubName,
  userId,
  householdId,
  myChildren,
  meetingPointLabel,
  reasons,
  existante,
  onRequested,
  badge,
}: {
  trip: HubTripRow
  hubName: string
  badge?: string
  userId: string
  householdId: string
  myChildren: Array<{ id: string; first_name: string }>
  meetingPointLabel?: string
  reasons?: Array<string>
  existante?: { id: string; status: string }
  onRequested: () => void
}) {
  const [open, setOpen] = useState(false)
  // Lot 5 (étape 2) : offre ferme du conducteur = réservation en un appui.
  const offre = useOffre(existante ? null : trip.id)
  // Planches 11-12 : un ou plusieurs enfants ; s'ils sont plusieurs, on
  // demande s'ils voyagent ensemble. Une demande par enfant, chacune avec
  // son statut.
  const [choisis, setChoisis] = useState<Array<string>>(
    myChildren[0] ? [myChildren[0].id] : [],
  )
  const [ensemble, setEnsemble] = useState(true)
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Demande de place : crée une entrée en_attente. Le matching propose,
  // seul le foyer conducteur accepte (interdit n°4).
  async function request() {
    if (!trip.id || choisis.length === 0) return
    setError(null)
    setSubmitting(true)

    const note =
      choisis.length > 1
        ? ensemble
          ? `${choisis.length} enfants de la même famille, qui voyagent ensemble.`
          : `${choisis.length} enfants de la même famille, demandes séparées.`
        : null
    const texte = [message.trim(), note].filter(Boolean).join(' ')
    const { error: insertError } = await supabase.from('trip_requests').insert(
      choisis.map((childId) => ({
        trip_id: trip.id as string,
        requester_id: userId,
        requester_household_id: householdId,
        child_id: childId,
        message: texte === '' ? null : texte,
      })),
    )

    if (insertError) {
      setError(
        insertError.code === '23505'
          ? 'Une demande est déjà en attente pour cet enfant sur ce trajet.'
          : messageErreur(insertError),
      )
      setSubmitting(false)
      return
    }

    setSubmitting(false)
    setSent(true)
    setOpen(false)
    onRequested()
  }

  const seats = trip.seats_available ?? 0
  const tropPeuDePlaces = ensemble && choisis.length > seats

  return (
    <li className="relative rounded-3xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 pt-6">
      {/* Planche 79 : le cercle d'origine est dit en toutes lettres. */}
      <div className="absolute -top-3 left-4 flex flex-wrap gap-2">
        <Etiquette teinte="lavande" className="px-3.5 py-1 text-sm">
          {trip.direction === 'aller' ? 'Aller' : 'Retour'}
        </Etiquette>
        <Etiquette teinte="menthe" className="px-3.5 py-1 text-sm">
          {badge ?? `Cercle : ${hubName}`}
        </Etiquette>
      </div>
      <div className="flex items-start gap-3">
        <Pastille icone={Car} teinte="peche" />
        <div className="min-w-0 flex-1">
          <p className="font-bold leading-snug text-[var(--forest)]">
            {trip.origin_label} → {trip.destination_label}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-700">
            <CalendarDays aria-hidden className="h-4 w-4" />
            <span>
              {trip.scheduled_at ? formatTripDate(trip.scheduled_at) : ''} ·{' '}
              {trip.direction === 'aller' ? 'aller' : 'retour'}
            </span>
          </p>
          <p className="mt-1 text-sm text-gray-600">
            {trip.driver_first_name
              ? `Conduit par ${trip.driver_first_name}`
              : 'Conducteur non renseigné'}
            {' · '}
            {seats} place{seats > 1 ? 's' : ''} offerte{seats > 1 ? 's' : ''}
            {' · '}
            {trip.children_count ?? 0} enfant
            {(trip.children_count ?? 0) > 1 ? 's' : ''} à bord
          </p>
          {meetingPointLabel && (
            <p className="text-sm text-gray-600">
              📍 Rendez-vous : {meetingPointLabel}
            </p>
          )}
        </div>
      </div>
      {reasons && (
        <ul className="mt-3 space-y-1 rounded-2xl bg-[var(--menthe)] p-3 text-sm text-[var(--forest)]">
          {reasons.map((reason, i) => (
            <li key={i}>• {reason}</li>
          ))}
        </ul>
      )}
      {!open && !sent && existante && (
        <div className="mt-3">
          <Link
            to="/demande/$id"
            params={{ id: existante.id }}
            className="btn-ghost block w-full px-4 py-3 text-center text-base font-semibold no-underline"
          >
            {existante.status === 'accepte'
              ? 'Votre enfant a déjà une place · voir'
              : 'Demande envoyée · voir'}
          </Link>
        </div>
      )}
      {!open && !sent && !existante && offre && trip.id && (
        <ReservationDirecte
          tripId={trip.id}
          offre={offre}
          destination={trip.destination_label}
          direction={trip.direction}
          enfants={myChildren}
        />
      )}
      {!open && !sent && !existante && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={
              offre
                ? 'btn-ghost w-full px-4 py-2.5 text-sm font-semibold'
                : 'btn-lagoon w-full px-4 py-3 text-base font-semibold'
            }
          >
            {offre ? 'Discuter d’abord' : 'Demander une place'}
          </button>
        </div>
      )}

      {sent && (
        <p className="mt-2 rounded-md bg-green-50 p-3 text-sm text-green-800">
          Demande envoyée. Le conducteur peut ouvrir la discussion ou refuser ;
          rien n’est réservé avant votre accord commun. Suivez-la dans « Mes
          demandes ».
        </p>
      )}

      {open &&
        (myChildren.length === 0 ? (
          <p className="mt-2 rounded-md bg-amber-50 p-3 text-sm text-amber-800">
            Ajoutez d’abord un enfant à votre foyer pour demander une place.
          </p>
        ) : (
          <div className="mt-3 space-y-3 rounded-2xl border border-[var(--bordure)] bg-white p-4">
            <fieldset>
              <legend className="block text-sm font-medium text-gray-700">
                Pour quel(s) enfant(s) ?
              </legend>
              <div className="mt-1 flex flex-wrap gap-3">
                {myChildren.map((child) => (
                  <label
                    key={child.id}
                    className="flex items-center gap-1.5 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={choisis.includes(child.id)}
                      onChange={(e) =>
                        setChoisis((c) =>
                          e.target.checked
                            ? [...c, child.id]
                            : c.filter((x) => x !== child.id),
                        )
                      }
                    />
                    {child.first_name}
                  </label>
                ))}
              </div>
              {choisis.length > 1 && (
                <div className="mt-2 space-y-1 text-sm">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="radio"
                      checked={ensemble}
                      onChange={() => setEnsemble(true)}
                    />
                    Ils voyagent ensemble, dans la même voiture
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="radio"
                      checked={!ensemble}
                      onChange={() => setEnsemble(false)}
                    />
                    Demandes séparées, chacun peut voyager autrement
                  </label>
                </div>
              )}
              {tropPeuDePlaces && (
                <p className="mt-2 rounded-md bg-amber-50 p-2 text-sm text-amber-900">
                  Ce trajet offre {seats} place{seats > 1 ? 's' : ''} pour{' '}
                  {choisis.length} enfants : il ne peut pas être une solution
                  complète pour qu’ils voyagent ensemble. Choisissez des
                  demandes séparées ou un autre trajet.
                </p>
              )}
            </fieldset>
            <div>
              <label
                htmlFor={`request-message-${trip.id}`}
                className="block text-sm font-medium text-gray-700"
              >
                Message (optionnel)
              </label>
              <textarea
                id={`request-message-${trip.id}`}
                rows={2}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
              />
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-full btn-ghost px-4 py-2 text-sm"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void request()}
                disabled={submitting || choisis.length === 0 || tropPeuDePlaces}
                className="w-full btn-lagoon px-4 py-2.5 text-sm font-semibold"
              >
                {submitting ? 'Envoi…' : 'Envoyer la demande'}
              </button>
            </div>
          </div>
        ))}

      {error && (
        <p className="mt-2 rounded-md bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
    </li>
  )
}

// ---------------------------------------------------------------------
// Points de rendez-vous (Doc1 §12.1, demande de Stéphane du 27/12/2026).
// Club : l'adresse du club est le premier point ; un membre propose un
// deuxième point, le responsable du cercle le valide.
// Quartier : les points dans le rayon du parent, du plus proche au plus
// loin (trois, puis « Voir plus ») ; tout membre propose un point, utilisable
// tout de suite par son foyer, suggéré aux autres après un vrai trajet ou
// le choix d'une deuxième famille. Jamais de numéro de maison (règle en
// base). Un point à moins de 100 m est proposé à la place.
// ---------------------------------------------------------------------
// Les types générés déclarent ces colonnes jamais vides : en réalité un
// point peut n'avoir ni position ni description, et la zone du parent
// peut être inconnue (pas de distance).
type PointCercle = Omit<
  Database['public']['Functions']['hub_meeting_points_for_me']['Returns'][number],
  'description' | 'photo_url' | 'lat' | 'lng' | 'distance_km' | 'rayon_km'
> & {
  description: string | null
  photo_url: string | null
  lat: number | null
  lng: number | null
  distance_km: number | null
  rayon_km: number | null
}

function MeetingPointsSection({
  hubId,
  hubKind,
  isAdmin,
  householdId,
  photoUrls,
  onChanged,
}: {
  hubId: string
  hubKind: HubKind
  isAdmin: boolean
  householdId: string
  photoUrls: Record<string, string>
  onChanged: () => void
}) {
  const quartier = hubKind === 'quartier'
  const [points, setPoints] = useState<Array<PointCercle>>([])
  const [voirPlus, setVoirPlus] = useState(false)
  const [adding, setAdding] = useState(false)
  const [lieu, setLieu] = useState<PlaceValue>({ placeId: null, label: '' })
  const [lieuComplet, setLieuComplet] = useState<LieuComplet | null>(null)
  const [label, setLabel] = useState('')
  const [description, setDescription] = useState('')
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [existant, setExistant] = useState<{
    label: string
    metres: number
  } | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  const charger = useCallback(async () => {
    const { data } = await supabase.rpc('hub_meeting_points_for_me', {
      p_hub: hubId,
    })
    setPoints(data ?? [])
  }, [hubId])

  useEffect(() => {
    void charger()
  }, [charger])

  function rafraichir() {
    void charger()
    onChanged()
  }

  function choisirLieu(next: PlaceValue) {
    setLieu(next)
    setExistant(null)
    setLabel(next.label)
    if (!next.placeId) {
      setLieuComplet(null)
      return
    }
    void lireLieu(next.placeId).then(setLieuComplet)
  }

  function fermerFormulaire() {
    setAdding(false)
    setLieu({ placeId: null, label: '' })
    setLieuComplet(null)
    setLabel('')
    setDescription('')
    setPhotoFile(null)
    setExistant(null)
  }

  async function proposer(force: boolean) {
    setError(null)
    setInfo(null)
    const nom = label.trim()
    if (nom === '') return
    if (adresseDeMaison(nom)) {
      setError(REFUS_NUMERO)
      return
    }
    if (photoFile && photoFile.size > 5 * 1024 * 1024) {
      setError('La photo dépasse 5 Mo.')
      return
    }
    setSubmitting(true)
    const { data, error: rpcError } = await supabase.rpc(
      'propose_meeting_point',
      {
        p_hub: hubId,
        p_label: nom,
        p_description: description.trim() || undefined,
        p_lat: lieuComplet?.lat ?? undefined,
        p_lng: lieuComplet?.lng ?? undefined,
        p_place: lieuComplet?.id ?? undefined,
        p_force: force,
      },
    )
    if (rpcError) {
      setError(messageErreur(rpcError))
      setSubmitting(false)
      return
    }
    const r = data as {
      statut: 'cree' | 'existant'
      id: string
      etat?: 'propose' | 'valide'
      label?: string
      metres?: number
    }
    if (r.statut === 'existant') {
      setExistant({ label: r.label ?? '', metres: r.metres ?? 0 })
      setSubmitting(false)
      return
    }

    if (photoFile && isAdmin) {
      const ext = photoFile.name.split('.').pop()?.toLowerCase() ?? 'jpg'
      const path = `${hubId}/${r.id}.${ext}`
      const { error: uploadError } = await supabase.storage
        .from(MP_PHOTO_BUCKET)
        .upload(path, photoFile, { upsert: true })
      if (!uploadError) {
        await supabase
          .from('meeting_points')
          .update({ photo_url: path })
          .eq('id', r.id)
      } else {
        setError(
          `Le point est créé mais la photo n’a pas pu être enregistrée : ${messageErreur(uploadError)}`,
        )
      }
    }

    if (r.etat === 'propose') {
      setInfo(
        quartier
          ? 'Point ajouté. Vous pouvez l’utiliser tout de suite ; il sera suggéré aux autres familles après un premier trajet ou quand une deuxième famille l’aura choisi.'
          : 'Proposition envoyée. Vous pouvez l’utiliser tout de suite ; elle sera visible par tous quand un responsable du cercle l’aura validée.',
      )
    }
    setSubmitting(false)
    fermerFormulaire()
    rafraichir()
  }

  async function valider(id: string) {
    setError(null)
    const { error: rpcError } = await supabase.rpc('validate_meeting_point', {
      p_mp: id,
    })
    if (rpcError) {
      setError(messageErreur(rpcError))
      return
    }
    rafraichir()
  }

  async function setDefault(id: string) {
    setError(null)
    const { error: rpcError } = await supabase.rpc(
      'meeting_point_set_default',
      { p_meeting_point: id },
    )
    if (rpcError) {
      setError(messageErreur(rpcError))
      return
    }
    rafraichir()
  }

  async function deletePoint(mp: PointCercle) {
    setError(null)
    // Suppression Storage EXPLICITE avant la ligne : le cascade SQL ne
    // supprime jamais les objets Storage.
    if (mp.photo_url) {
      const { error: removeError } = await supabase.storage
        .from(MP_PHOTO_BUCKET)
        .remove([mp.photo_url])
      if (removeError) {
        setError(
          `La photo n’a pas pu être supprimée : ${messageErreur(removeError)}`,
        )
        return
      }
    }
    const { error: deleteError } = await supabase
      .from('meeting_points')
      .delete()
      .eq('id', mp.id)
    if (deleteError) {
      setError(messageErreur(deleteError))
      return
    }
    setConfirmDeleteId(null)
    rafraichir()
  }

  // Club : points validés, plus les propositions (en attente) pour le
  // responsable et pour leur auteur. Quartier : suggérés ou à moi.
  const enAttente = points.filter((p) => p.statut === 'propose' && !p.suggere)
  const affichables = points.filter((p) => p.suggere || p.mien)
  const { visibles, autres } = quartier
    ? pointsDuQuartier(affichables)
    : { visibles: affichables, autres: [] as Array<PointCercle> }
  const listes = voirPlus ? [...visibles, ...autres] : visibles
  const validesClub = points.filter((p) => p.statut === 'valide').length

  function ligne(mp: PointCercle) {
    const attente = mp.statut === 'propose' && !mp.suggere
    return (
      <li
        key={mp.id}
        className="flex flex-wrap items-center gap-3 rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] px-4 py-3.5"
      >
        {photoUrls[mp.id] ? (
          <img
            src={photoUrls[mp.id]}
            alt={`Photo du point de rendez-vous ${mp.label}`}
            className="h-12 w-12 shrink-0 rounded-full object-cover"
          />
        ) : (
          <Pastille icone={MapPinned} teinte="creme" />
        )}
        <div className="min-w-0 flex-1">
          <p className="font-bold leading-snug text-[var(--forest)]">
            {mp.label}
            {mp.is_default && (
              <Etiquette className="ml-2 align-middle">Par défaut</Etiquette>
            )}
            {attente && (
              <Etiquette className="ml-2 align-middle">
                {quartier ? 'Votre point' : 'En attente de validation'}
              </Etiquette>
            )}
          </p>
          {(mp.description || mp.distance_km != null) && (
            <p className="text-sm text-gray-600">
              {mp.description}
              {mp.description && mp.distance_km != null ? ' · ' : ''}
              {mp.distance_km != null &&
                distanceLisible(Number(mp.distance_km) * 1000)}
            </p>
          )}
        </div>
        {isAdmin && (
          <div className="flex shrink-0 flex-wrap gap-2">
            {attente && (
              <button
                type="button"
                onClick={() => void valider(mp.id)}
                className="rounded-md bg-[var(--forest)] px-2 py-1 text-xs font-semibold text-white"
              >
                Valider
              </button>
            )}
            {!attente && !mp.is_default && (
              <button
                type="button"
                onClick={() => void setDefault(mp.id)}
                className="rounded-md border border-gray-300 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100"
              >
                Définir par défaut
              </button>
            )}
            {confirmDeleteId === mp.id ? (
              <>
                <button
                  type="button"
                  onClick={() => void deletePoint(mp)}
                  className="rounded-md bg-red-600 px-2 py-1 text-xs font-medium text-white hover:bg-red-700"
                >
                  Confirmer
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="rounded-md border border-gray-300 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100"
                >
                  Annuler
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(mp.id)}
                className="rounded-md border border-gray-300 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
              >
                {attente ? 'Refuser' : 'Supprimer'}
              </button>
            )}
          </div>
        )}
      </li>
    )
  }

  return (
    <>
      <h3 className="mt-7 text-lg font-bold text-[var(--forest)]">
        Points de rendez-vous
      </h3>
      {listes.length === 0 && (!isAdmin || enAttente.length === 0) ? (
        <p className="text-sm text-gray-600">
          {quartier
            ? 'Aucun point de rendez-vous près de chez vous pour l’instant. Proposez un parking, une école, un croisement ou un arrêt de bus.'
            : 'Aucun point de rendez-vous défini. Un lieu connu de tous simplifie les dépôts et les récupérations.'}
        </p>
      ) : (
        <ul className="space-y-3">{listes.map(ligne)}</ul>
      )}
      {quartier && autres.length > 0 && (
        <button
          type="button"
          onClick={() => setVoirPlus((v) => !v)}
          className="text-sm font-semibold text-[var(--lagoon-deep)] underline"
        >
          {voirPlus ? 'Voir moins' : `Voir plus (${autres.length})`}
        </button>
      )}
      {isAdmin && enAttente.filter((p) => !p.mien).length > 0 && (
        <>
          <p className="text-sm font-semibold text-gray-700">
            Propositions à valider
          </p>
          <ul className="space-y-3">
            {enAttente.filter((p) => !p.mien).map(ligne)}
          </ul>
        </>
      )}

      {info && (
        <p className="rounded-md bg-[var(--carte)] p-3 text-sm text-gray-700">
          {info}
        </p>
      )}

      {!adding && (isAdmin || quartier || validesClub < 2) && (
        <button
          type="button"
          onClick={() => {
            setAdding(true)
            setInfo(null)
          }}
          className="btn-ghost px-3.5 py-2 text-sm font-semibold"
        >
          {quartier
            ? 'Proposer un autre point de rendez-vous'
            : isAdmin
              ? 'Ajouter un point de rendez-vous'
              : 'Proposer un point de rendez-vous'}
        </button>
      )}

      {adding && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void proposer(false)
          }}
          className="space-y-3 rounded-2xl border border-[var(--bordure)] bg-white p-4"
        >
          <p className="text-sm font-semibold text-[var(--forest)]">
            {RAPPEL_POINT}
          </p>
          <div>
            <label
              htmlFor="mp-lieu"
              className="block text-sm font-medium text-gray-700"
            >
              Rechercher le lieu
            </label>
            <PlaceField
              id="mp-lieu"
              householdId={householdId}
              value={lieu}
              onChange={choisirLieu}
              placeholder="Parking, école, arrêt de bus, croisement…"
              aide="Écoles, parkings, places, commerces, croisements de deux rues, arrêts de bus, repères connus. Jamais de numéro de maison."
            />
            {lieuComplet?.address && (
              <p className="mt-1 text-xs text-gray-600">
                📍 {lieuComplet.address}
              </p>
            )}
          </div>
          <div>
            <label
              htmlFor="mp-label"
              className="block text-sm font-medium text-gray-700"
            >
              Nom affiché
            </label>
            <input
              id="mp-label"
              type="text"
              required
              value={label}
              onChange={(e) => {
                setLabel(e.target.value)
                setExistant(null)
              }}
              className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
              placeholder="Coin rue des Lilas et avenue des Tilleuls"
            />
          </div>
          <div>
            <label
              htmlFor="mp-description"
              className="block text-sm font-medium text-gray-700"
            >
              Précision (optionnelle)
            </label>
            <textarea
              id="mp-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
              placeholder="Devant la grille, côté parking"
            />
          </div>
          {isAdmin && (
            <div>
              <label
                htmlFor="mp-photo"
                className="block text-sm font-medium text-gray-700"
              >
                Photo (optionnelle)
              </label>
              <input
                id="mp-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                className="mt-1 w-full text-sm text-gray-700"
              />
            </div>
          )}

          {existant && (
            <div className="rounded-xl bg-[var(--carte)] p-3 text-sm text-gray-800">
              <p>
                « {existant.label} » existe déjà,{' '}
                {distanceLisible(existant.metres)}. Mieux vaut utiliser
                celui-là.
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={fermerFormulaire}
                  className="btn-lagoon px-3 py-1.5 text-xs font-semibold"
                >
                  Utiliser « {existant.label} »
                </button>
                <button
                  type="button"
                  onClick={() => void proposer(true)}
                  className="btn-ghost px-3 py-1.5 text-xs"
                >
                  Créer quand même
                </button>
              </div>
            </div>
          )}

          {!existant && (
            <div className="flex gap-3">
              <button
                type="button"
                onClick={fermerFormulaire}
                className="w-full btn-ghost px-4 py-2 text-sm"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={submitting || label.trim() === ''}
                className="w-full btn-lagoon px-4 py-2.5 text-sm font-semibold"
              >
                {submitting
                  ? 'Enregistrement…'
                  : isAdmin
                    ? 'Ajouter'
                    : 'Proposer'}
              </button>
            </div>
          )}
        </form>
      )}

      {error && (
        <p className="mt-2 rounded-md bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
    </>
  )
}

// Partage de l'invitation par un responsable du hub.
//
// Le lien transporte le code d'adhésion, rien de plus : la personne devra
// se connecter, accepter le Pacte de Hub, et attendre qu'un responsable
// valide sa demande. Le code reste affiché pour qui préfère le dicter.
//
// WhatsApp passe par wa.me, qui ouvre l'application installée sur mobile
// et WhatsApp Web sur ordinateur : aucune interface de programmation,
// aucun compte professionnel, aucune donnée transmise à WhatsApp par
// nous — c'est la personne qui choisit le destinataire dans son propre
// téléphone. Le même texte sert pour un SMS ou un email.
function ShareInvitation({
  hubName,
  joinCode,
}: {
  hubName: string
  joinCode: string
}) {
  const [copied, setCopied] = useState<'lien' | 'message' | null>(null)
  // `window` n'existe pas au prérendu : l'origine est lue après montage,
  // donc le lien n'est jamais construit pendant le rendu serveur.
  const [origin, setOrigin] = useState('')

  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  const link = origin ? invitationLink(joinCode, origin) : ''
  const message = origin ? invitationMessage(hubName, link) : ''

  async function copy(what: 'lien' | 'message') {
    if (!origin) return
    const text = what === 'lien' ? link : message
    try {
      await navigator.clipboard.writeText(text)
      setCopied(what)
    } catch {
      // Presse-papiers refusé (contexte non sécurisé, permission) : le
      // lien reste sélectionnable à la main juste en dessous.
      setCopied(null)
    }
  }

  return (
    <div className="rounded-3xl border-[1.5px] border-[var(--turquoise)] bg-[var(--menthe)] p-4">
      <div className="flex items-start gap-3">
        <Pastille icone={QrCode} teinte="blanc" />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-[var(--forest)]">
            Invitez une famille en partageant ce lien. Vous validerez ensuite sa
            demande avant qu'elle ne voie les trajets.
          </p>

          <p className="mt-2 text-sm font-bold text-[var(--forest)]">
            Code d'adhésion :{' '}
            <span className="font-mono text-base font-semibold tracking-widest">
              {joinCode}
            </span>
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {origin && (
          <a
            href={whatsappShareUrl(message)}
            target="_blank"
            rel="noreferrer"
            className="btn-lagoon px-3.5 py-1.5 text-sm font-semibold"
          >
            Partager par WhatsApp
          </a>
        )}
        <button
          type="button"
          onClick={() => void copy('lien')}
          className="rounded-full border border-[var(--turquoise)] bg-white px-4 py-1.5 text-sm font-semibold text-[var(--forest)] hover:bg-[var(--carte)]"
        >
          Copier le lien
        </button>
        <button
          type="button"
          onClick={() => void copy('message')}
          className="rounded-full border border-[var(--turquoise)] bg-white px-4 py-1.5 text-sm font-semibold text-[var(--forest)] hover:bg-[var(--carte)]"
        >
          Copier le message
        </button>
      </div>

      {copied && (
        <p className="mt-2 text-sm text-[var(--forest)]">
          {copied === 'lien' ? 'Lien copié.' : 'Message copié.'}
        </p>
      )}

      {origin && (
        <p className="mt-2 break-all font-mono text-xs text-[var(--turquoise-deep)]">
          {link}
        </p>
      )}
    </div>
  )
}

// Boucle d'invitation, étape 1 (note de Stéphane du 18/12, écrans A, B
// et C). Aucun trajet du hub ne correspond au prochain besoin du foyer :
// on propose, sans jamais forcer, de partager la demande dans un groupe
// extérieur. Le message est modifiable et ne contient aucune donnée de
// l'enfant. Le lien est unique pour ce trajet et ce parent (0038) ; il
// n'ouvre rien par lui-même : Pacte puis validation par un responsable.
// Choix provisoire en attendant Stéphane : proposition immédiate dès
// qu'aucun trajet ne correspond.
function PartagerDemande({
  hubId,
  hubName,
  joinCode,
  need,
  ouvertParDefaut,
}: {
  hubId: string
  hubName: string
  joinCode: string
  need: MyNeed
  // Lot 2 : recherche pour un trajet précis (?trajet=…). Le partage est
  // toujours proposé ; ouvert d'emblée si personne ne correspond.
  ouvertParDefaut?: boolean
}) {
  const cible = ouvertParDefaut !== undefined
  const [masque, setMasque] = useState(false)
  const [ouvert, setOuvert] = useState(ouvertParDefaut ?? false)
  const [jeton, setJeton] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [fait, setFait] = useState<string | null>(null)
  const [origin, setOrigin] = useState('')
  const [texte, setTexte] = useState('')

  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  const LIEN = '[lien]'
  useEffect(() => {
    const date = new Date(need.scheduled_at)
    setTexte(
      shareRequestMessage({
        hubName,
        direction: need.direction,
        lieu:
          need.direction === 'aller'
            ? need.destination_label
            : need.origin_label,
        jour: date.toLocaleDateString('fr-BE', {
          timeZone: 'Europe/Brussels',
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        }),
        heure: date.toLocaleTimeString('fr-BE', {
          timeZone: 'Europe/Brussels',
          hour: '2-digit',
          minute: '2-digit',
        }),
        link: LIEN,
      }),
    )
  }, [hubName, need])

  if (masque) return null

  async function partager(canal: 'partage_natif' | 'whatsapp' | 'copie') {
    if (!origin) return
    setErreur(null)
    setFait(null)
    setEnvoi(true)
    let t = jeton
    if (!t) {
      const { data, error } = await supabase.rpc('create_share_link', {
        p_hub: hubId,
        p_trip: need.id,
        p_channel: canal,
      })
      if (error || typeof data !== 'string') {
        setEnvoi(false)
        setErreur(messageErreur(error))
        return
      }
      t = data
      setJeton(data)
    }
    setEnvoi(false)
    const lien = invitationLink(joinCode, origin, t)
    const message = texte.includes(LIEN)
      ? texte.replace(LIEN, lien)
      : `${texte} ${lien}`

    if (canal === 'partage_natif' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ text: message })
        setFait('Demande partagée.')
      } catch {
        // Partage annulé par la personne : rien à signaler.
      }
      return
    }
    if (canal === 'whatsapp') {
      window.open(whatsappShareUrl(message), '_blank', 'noopener')
      return
    }
    try {
      await navigator.clipboard.writeText(message)
      setFait('Message copié. Collez-le dans le groupe de votre choix.')
    } catch {
      setErreur('Copie impossible : sélectionnez le message à la main.')
    }
  }

  return (
    <div className="mt-6 space-y-3">
      <LigneCarte
        actif
        icone={Bell}
        teinte="blanc"
        titre={
          cible
            ? 'Demander dans un groupe WhatsApp'
            : 'Personne n’est disponible dans ce cercle pour l’instant.'
        }
        sousTitre="Partager la demande dans un groupe (équipe, classe…) ? Les parents qui font ce trajet pourront rejoindre le cercle, après validation par un responsable."
        statut="info"
        libelleStatut="information"
      />
      {!ouvert ? (
        <div className="space-y-3">
          <BoutonBas icone={Bell} onClick={() => setOuvert(true)}>
            {cible
              ? 'Demander dans un groupe WhatsApp'
              : 'Partager dans un groupe'}
          </BoutonBas>
          <BoutonBas variante="secondaire" onClick={() => setMasque(true)}>
            Attendre encore
          </BoutonBas>
        </div>
      ) : (
        <div className="space-y-2 rounded-2xl border border-[var(--bordure)] bg-white p-4">
          <label className="block text-sm font-medium text-[var(--forest)]">
            Message (modifiable)
            <textarea
              rows={4}
              maxLength={600}
              value={texte}
              onChange={(e) => setTexte(e.target.value)}
              className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
            />
          </label>
          <p className="text-xs text-gray-600">
            Le lien remplacera « {LIEN} ». N’ajoutez ni prénom, ni âge, ni
            adresse : le message part hors de Mooveee.
          </p>
          <div className="flex flex-wrap gap-2">
            {typeof navigator !== 'undefined' &&
              typeof navigator.share === 'function' && (
                <button
                  type="button"
                  disabled={envoi}
                  onClick={() => void partager('partage_natif')}
                  className="btn-lagoon px-3.5 py-1.5 text-sm font-semibold"
                >
                  Partager…
                </button>
              )}
            <button
              type="button"
              disabled={envoi}
              onClick={() => void partager('whatsapp')}
              className="btn-lagoon px-3.5 py-1.5 text-sm font-semibold"
            >
              WhatsApp
            </button>
            <button
              type="button"
              disabled={envoi}
              onClick={() => void partager('copie')}
              className="btn-ghost px-3.5 py-1.5 text-sm"
            >
              Copier le message
            </button>
          </div>
        </div>
      )}
      {fait && <p className="text-sm text-teal-800">{fait}</p>}
      {erreur && (
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
          {erreur}
        </p>
      )}
    </div>
  )
}

// Retrait d'un membre validé : acte HUMAIN d'un responsable du hub, en
// deux temps pour éviter le clic malheureux. La base l'autorise déjà
// (policy hub_members_admin_delete) ; seule l'interface manquait.
// Un responsable ne peut retirer ni lui-même ni un autre responsable :
// il faut d'abord retirer le rôle, ce qui laisse une décision explicite
// entre deux personnes plutôt qu'un bouton qui démet un pair.
// Le retrait coupe l'accès aux trajets et aux membres (auth_hub_ids ne
// retient que les adhésions validées) sans toucher au foyer, aux enfants
// ni à l'historique d'entraide de la famille.
function ValidatedMemberRow({
  hubId,
  member,
  canRemove,
  canChangeRole,
  onChanged,
}: {
  hubId: string
  member: HubMemberProfile
  canRemove: boolean
  canChangeRole: boolean
  onChanged: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Coadministrateur : la colonne hub_members.is_admin et la policy
  // hub_members_admin_update existent depuis l'étape 5 ; seul le bouton
  // manquait. Un hub ne doit pas dépendre d'une seule personne (retour
  // du porteur, 22/10/2026).
  //
  // Un responsable ne change jamais SON PROPRE rôle : sans cela, le
  // dernier responsable d'un hub pourrait se démettre et laisser le
  // groupe sans personne pour valider les arrivées.
  async function setRole(isAdmin: boolean) {
    setError(null)
    setSubmitting(true)

    const { error: updateError } = await supabase
      .from('hub_members')
      .update({ is_admin: isAdmin })
      .eq('hub_id', hubId)
      .eq('user_id', member.user_id)

    if (updateError) {
      setError(messageErreur(updateError))
      setSubmitting(false)
      return
    }

    onChanged()
  }

  async function remove() {
    setError(null)
    setSubmitting(true)

    const { error: deleteError } = await supabase
      .from('hub_members')
      .delete()
      .eq('hub_id', hubId)
      .eq('user_id', member.user_id)

    if (deleteError) {
      setError(messageErreur(deleteError))
      setSubmitting(false)
      setConfirming(false)
      return
    }

    onChanged()
  }

  return (
    <li className="rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] px-4 py-3.5 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="flex items-center gap-3">
          <Pastille
            initiale={member.first_name.slice(0, 1).toUpperCase()}
            teinte="menthe"
          />
          <span className="font-bold text-[var(--forest)]">
            {memberDisplayName(member)}
          </span>
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {member.is_admin && <Etiquette>Admin</Etiquette>}
          {canChangeRole && !confirming && (
            <button
              type="button"
              onClick={() => void setRole(!member.is_admin)}
              disabled={submitting}
              className="rounded-full border border-[var(--bordure)] bg-white px-3 py-1.5 text-sm font-semibold text-[var(--forest)] hover:bg-[var(--carte)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {member.is_admin ? 'Retirer le rôle' : 'Nommer responsable'}
            </button>
          )}
          {canRemove && !confirming && (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="rounded-full border border-[var(--bordure)] bg-white px-3 py-1.5 text-sm font-semibold text-[var(--forest)] hover:bg-[var(--carte)]"
            >
              Retirer
            </button>
          )}
          {canRemove && confirming && (
            <>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={submitting}
                className="rounded-full border border-[var(--bordure)] bg-white px-3 py-1.5 text-sm font-semibold text-[var(--forest)] hover:bg-[var(--carte)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void remove()}
                disabled={submitting}
                className="rounded-full border border-red-200 bg-white px-3 py-1.5 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? 'Retrait…' : 'Confirmer le retrait'}
              </button>
            </>
          )}
        </div>
      </div>
      {confirming && !error && (
        <p className="mt-2 text-sm text-gray-500">
          Cette famille n'aura plus accès aux trajets ni aux membres de ce
          cercle. Elle pourra redemander à rejoindre avec le code.
        </p>
      )}
      {error && (
        <p className="mt-2 rounded-md bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
    </li>
  )
}

function PendingMemberRow({
  hubId,
  member,
  onChanged,
}: {
  hubId: string
  member: HubMemberProfile
  onChanged: () => void
}) {
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Validation et refus : actes HUMAINS d'un admin, jamais automatisés.
  async function validate() {
    setError(null)
    setSubmitting(true)

    const { error: updateError } = await supabase
      .from('hub_members')
      .update({ validated_at: new Date().toISOString() })
      .eq('hub_id', hubId)
      .eq('user_id', member.user_id)

    if (updateError) {
      setError(messageErreur(updateError))
      setSubmitting(false)
      return
    }

    onChanged()
  }

  // Document unique (C) : refuser une famille demande confirmation.
  const [confirmerRefus, setConfirmerRefus] = useState(false)

  async function refuse() {
    setConfirmerRefus(false)
    setError(null)
    setSubmitting(true)

    const { error: deleteError } = await supabase
      .from('hub_members')
      .delete()
      .eq('hub_id', hubId)
      .eq('user_id', member.user_id)

    if (deleteError) {
      setError(messageErreur(deleteError))
      setSubmitting(false)
      return
    }

    onChanged()
  }

  return (
    <li className="rounded-2xl border-[1.5px] border-[var(--turquoise)] bg-[var(--menthe)] px-4 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="flex items-center gap-3">
          <Pastille
            initiale={member.first_name.slice(0, 1).toUpperCase()}
            teinte="blanc"
          />
          <span className="font-bold text-[var(--forest)]">
            {memberDisplayName(member)}
            <Clock3
              aria-hidden
              className="ml-2 inline h-5 w-5 align-text-bottom text-[#e39a1c]"
            />
            <span className="sr-only">en attente</span>
          </span>
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() =>
              confirmerRefus ? void refuse() : setConfirmerRefus(true)
            }
            disabled={submitting}
            className="rounded-full border border-red-200 bg-white px-3 py-1.5 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {confirmerRefus ? 'Oui, refuser' : 'Refuser'}
          </button>
          {confirmerRefus && (
            <button
              type="button"
              onClick={() => setConfirmerRefus(false)}
              className="btn-ghost px-3 py-1.5 text-sm"
            >
              Annuler
            </button>
          )}
          <button
            type="button"
            onClick={() => void validate()}
            disabled={submitting}
            className="btn-lagoon px-3.5 py-1.5 text-sm font-semibold"
          >
            Valider
          </button>
        </div>
      </div>
      {error && (
        <p className="mt-2 rounded-md bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
    </li>
  )
}

function JoinHubForm({
  userId,
  householdId,
  alreadyMemberHubIds,
  onJoined,
}: {
  userId: string
  householdId: string
  alreadyMemberHubIds: Array<string>
  onJoined: () => void
}) {
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState('')
  const [searching, setSearching] = useState(false)
  const [foundHub, setFoundHub] = useState<{
    id: string
    name: string
    kind: HubKind
    municipality: string
  } | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [pactAccepted, setPactAccepted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const runSearch = useCallback(async (rawCode: string) => {
    setError(null)
    setNotFound(false)
    setFoundHub(null)
    setSearching(true)

    const { data, error: rpcError } = await supabase.rpc('hub_for_join_code', {
      p_code: rawCode,
    })

    setSearching(false)
    if (rpcError) {
      setError(messageErreur(rpcError))
      return
    }

    const hub = data?.[0] ?? null
    if (!hub) {
      setNotFound(true)
      return
    }
    setFoundHub(hub)
  }, [])

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await runSearch(code)
  }

  // Invitation reçue par lien : le formulaire s'ouvre avec le code déjà
  // rempli et le hub déjà cherché. La personne n'a plus qu'à lire le
  // Pacte et demander à rejoindre — le lien ne saute aucune étape.
  const invitationHandled = useRef(false)
  const [lienPartage, setLienPartage] = useState<string | null>(null)
  const [trajetDemande, setTrajetDemande] = useState<string | null>(null)
  useEffect(() => {
    if (invitationHandled.current) return
    const invitation = readInvitation()
    if (!invitation) return
    invitationHandled.current = true
    setOpen(true)
    setCode(invitation.code)
    setLienPartage(invitation.lien ?? null)
    // Mesure de la boucle d'invitation (0038) : jamais bloquante.
    if (invitation.lien) {
      // Un appel PostgREST ne part qu'une fois « then » appelé : `void`
      // seul ne l'enverrait jamais.
      void supabase
        .rpc('record_share_link_event', {
          p_token: invitation.lien,
          p_kind: 'lien_ouvert',
        })
        .then(() => undefined)
    }
    void runSearch(invitation.code)
    void lireApercuInvitation(invitation.code, invitation.lien).then((a) =>
      setTrajetDemande(a.trajet),
    )
  }, [runSearch])

  // Document unique (D) : déjà membre (ou demande en attente), le bandeau
  // « invitation » n'a plus de raison d'être.
  useEffect(() => {
    if (foundHub && alreadyMemberHubIds.includes(foundHub.id)) {
      forgetInvitation()
    }
  }, [foundHub, alreadyMemberHubIds])

  async function join() {
    if (!foundHub) return
    setError(null)
    setSubmitting(true)

    // Entrée non validée : un admin du hub valide ou refuse ensuite.
    const { error: memberError } = await supabase.from('hub_members').insert({
      hub_id: foundHub.id,
      user_id: userId,
      household_id: householdId,
    })

    // 23505 : la demande existe déjà (double clic, deuxième essai). Ce
    // n'est pas un échec pour le parent : on poursuit comme si elle
    // venait de partir (retour de Stéphane, 22/12).
    if (memberError && memberError.code !== '23505') {
      setError(messageErreur(memberError))
      setSubmitting(false)
      return
    }

    const { error: pactError } = await supabase
      .from('hub_pact_acceptances')
      .insert({
        hub_id: foundHub.id,
        user_id: userId,
        pact_version: PACT_VERSION,
      })

    if (pactError && pactError.code !== '23505') {
      setError(messageErreur(pactError))
      setSubmitting(false)
      return
    }

    if (lienPartage) {
      // Un appel PostgREST ne part qu'une fois « then » appelé : `void`
      // seul ne l'enverrait jamais.
      void supabase
        .rpc('record_share_link_event', {
          p_token: lienPartage,
          p_kind: 'adhesion_demandee',
        })
        .then(() => undefined)
    }

    // La demande est partie : l'invitation a joué son rôle.
    forgetInvitation()

    setMessage(
      `Demande envoyée pour « ${foundHub.name} ». Un administrateur du cercle doit maintenant la valider.`,
    )
    setFoundHub(null)
    setCode('')
    setPactAccepted(false)
    setSubmitting(false)
    setOpen(false)
    onJoined()
  }

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold text-[var(--forest)]">
        Rejoindre un cercle
      </h2>

      {message && (
        <p className="mt-3 rounded-md bg-green-50 p-3 text-sm text-green-800">
          {message}
        </p>
      )}

      {!open ? (
        <BoutonBas
          icone={QrCode}
          variante="secondaire"
          onClick={() => {
            setOpen(true)
            setMessage(null)
          }}
        >
          Saisir un code d’adhésion
        </BoutonBas>
      ) : (
        <div className="space-y-3 rounded-3xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4">
          <form onSubmit={search} className="flex gap-3">
            <input
              type="text"
              required
              placeholder="Par exemple : ABC123"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              maxLength={6}
              className="w-full field-lagoon px-3 py-2 font-mono text-sm uppercase tracking-widest"
            />
            <button
              type="submit"
              disabled={searching || code.trim().length < 6}
              className="shrink-0 btn-lagoon px-4 py-2.5 text-sm font-semibold"
            >
              {searching ? 'Recherche…' : 'Chercher'}
            </button>
          </form>

          {notFound && (
            <p className="mt-3 rounded-md bg-amber-50 p-3 text-sm text-amber-800">
              Aucun cercle ne correspond à ce code. Vérifiez-le avec la personne
              qui vous l’a transmis.
            </p>
          )}

          {foundHub && (
            <div className="mt-4 rounded-2xl border border-[var(--bordure)] bg-white p-4">
              {alreadyMemberHubIds.includes(foundHub.id) ? (
                <p className="text-sm text-gray-600">
                  Vous êtes déjà membre de « {foundHub.name} », ou votre demande
                  est déjà en attente.
                </p>
              ) : (
                <>
                  <p className="font-bold text-[var(--forest)]">
                    {foundHub.name}
                  </p>
                  <p className="text-sm text-gray-600">
                    {KIND_LABELS[foundHub.kind]} · {foundHub.municipality}
                  </p>
                  {trajetDemande && (
                    <p className="mt-2 rounded-xl bg-[var(--menthe)] p-2 text-sm text-[var(--forest)]">
                      Trajet demandé : {trajetDemande}
                    </p>
                  )}

                  <PactText />
                  <label className="mt-3 flex items-start gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={pactAccepted}
                      onChange={(e) => setPactAccepted(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    J’ai lu le Pacte du cercle et je m’engage à le respecter.
                  </label>

                  <button
                    type="button"
                    disabled={!pactAccepted || submitting}
                    onClick={() => void join()}
                    className="mt-4 w-full btn-lagoon px-4 py-2.5 text-sm font-semibold"
                  >
                    {submitting
                      ? 'Envoi de la demande…'
                      : 'Demander à rejoindre ce cercle'}
                  </button>
                </>
              )}
            </div>
          )}

          {error && (
            <p className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-800">
              {error}
            </p>
          )}
        </div>
      )}
    </section>
  )
}

function CreateHubForm({
  userId,
  householdId,
  onCreated,
}: {
  userId: string
  householdId: string
  onCreated: (hubId: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  // Document unique (D) : aucun type présélectionné.
  const [kind, setKind] = useState<HubKind | ''>('')
  // Stéphane, 27/12 : un seul champ « Rechercher le club ou le lieu ».
  // Le nom, l'adresse, la commune et la position se remplissent seuls ;
  // sans résultat, la commune se tape à la main.
  const [lieu, setLieu] = useState<PlaceValue>({ placeId: null, label: '' })
  const [lieuComplet, setLieuComplet] = useState<LieuComplet | null>(null)
  const [municipality, setMunicipality] = useState('')
  const [pactAccepted, setPactAccepted] = useState(false)

  function choisirLieu(next: PlaceValue) {
    setLieu(next)
    if (!next.placeId) {
      setLieuComplet(null)
      return
    }
    void lireLieu(next.placeId).then((l) => {
      setLieuComplet(l)
      if (l?.municipality) setMunicipality(l.municipality)
      setName((n) => (n.trim() === '' && l ? l.label : n))
    })
  }
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (kind === '') {
      setError('Choisissez le type du cercle.')
      return
    }
    const hubKind: HubKind = kind
    setSubmitting(true)

    // Le code doit être unique : en cas de collision (contrainte unique
    // en base), on retire un nouveau code, quelques tentatives suffisent.
    let hubId: string | null = null
    for (let attempt = 0; attempt < 5 && hubId === null; attempt++) {
      const { data: created, error: hubError } = await supabase
        .from('hubs')
        .insert({
          name: name.trim(),
          kind: hubKind,
          place_label: (lieuComplet?.address ?? lieu.label).trim(),
          municipality: municipality.trim(),
          place_lat: lieuComplet?.lat ?? null,
          place_lng: lieuComplet?.lng ?? null,
          owner_id: userId,
          join_code: generateJoinCode(),
        })
        .select('id')
        .single()

      if (hubError) {
        if (hubError.code === '23505' && attempt < 4) continue
        setError(messageErreur(hubError))
        setSubmitting(false)
        return
      }
      hubId = created.id
    }

    if (!hubId) {
      setError('Impossible de générer un code d’adhésion unique.')
      setSubmitting(false)
      return
    }

    // Le créateur est owner et premier membre validé et admin. Le hub
    // démarre en statut solo (défaut en base).
    const { error: memberError } = await supabase.from('hub_members').insert({
      hub_id: hubId,
      user_id: userId,
      household_id: householdId,
      is_admin: true,
      validated_at: new Date().toISOString(),
    })

    if (memberError) {
      setError(messageErreur(memberError))
      setSubmitting(false)
      return
    }

    const { error: pactError } = await supabase
      .from('hub_pact_acceptances')
      .insert({ hub_id: hubId, user_id: userId, pact_version: PACT_VERSION })

    if (pactError) {
      setError(messageErreur(pactError))
      setSubmitting(false)
      return
    }

    // Club, école… : l'adresse du lieu devient le premier point de
    // rendez-vous, visible tout de suite. Un échec ici ne bloque rien.
    await supabase.rpc('hub_create_first_meeting_point', { p_hub: hubId })

    setOpen(false)
    setSubmitting(false)
    setName('')
    setLieu({ placeId: null, label: '' })
    setLieuComplet(null)
    setMunicipality('')
    setPactAccepted(false)
    onCreated(hubId)
  }

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold text-[var(--forest)]">
        Créer un cercle
      </h2>

      {!open ? (
        <BoutonBas icone={Plus} onClick={() => setOpen(true)}>
          Créer un nouveau cercle
        </BoutonBas>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-3xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4"
        >
          <div>
            <label
              htmlFor="hub-kind"
              className="block text-sm font-medium text-gray-700"
            >
              Type
            </label>
            <select
              id="hub-kind"
              value={kind}
              onChange={(e) => setKind(e.target.value as HubKind)}
              required
              className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
            >
              <option value="" disabled>
                Choisissez un type
              </option>
              {Object.entries(KIND_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="hub-place"
              className="block text-sm font-medium text-gray-700"
            >
              {kind === 'quartier'
                ? 'Rechercher le quartier ou un lieu connu'
                : 'Rechercher le club ou le lieu'}
            </label>
            <PlaceField
              id="hub-place"
              householdId={householdId}
              value={lieu}
              onChange={choisirLieu}
              placeholder="Par exemple : TC Waterloo"
              aide="Tapez le nom du club, de l'école ou de la salle : l'adresse et la commune se remplissent seules."
            />
            {lieuComplet?.address && (
              <p className="mt-1 text-sm text-gray-700">
                📍 {lieuComplet.address}
              </p>
            )}
          </div>

          {(!lieuComplet || !lieuComplet.municipality) && (
            <div>
              <label
                htmlFor="hub-municipality"
                className="block text-sm font-medium text-gray-700"
              >
                Commune
              </label>
              <input
                id="hub-municipality"
                type="text"
                required
                placeholder="Par exemple : Waterloo"
                value={municipality}
                onChange={(e) => setMunicipality(e.target.value)}
                className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="hub-name"
              className="block text-sm font-medium text-gray-700"
            >
              Nom du cercle (modifiable)
            </label>
            <input
              id="hub-name"
              type="text"
              required
              placeholder="Par exemple : École Saint-Joseph — primaires"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
            />
          </div>

          <PactText geste="creer" />
          <label className="flex items-start gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={pactAccepted}
              onChange={(e) => setPactAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            J’ai lu le Pacte du cercle et je m’engage à le respecter.
          </label>

          {error && (
            <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
              {error}
            </p>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                setError(null)
              }}
              className="w-full btn-ghost px-4 py-2 text-sm"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={
                submitting ||
                !pactAccepted ||
                name.trim() === '' ||
                lieu.label.trim() === '' ||
                municipality.trim() === ''
              }
              className="w-full btn-lagoon px-4 py-2.5 text-sm font-semibold"
            >
              {submitting ? 'Création…' : 'Créer le cercle'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
