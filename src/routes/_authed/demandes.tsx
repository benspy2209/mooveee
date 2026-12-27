import { useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { LIBELLE_BESOIN, etatBesoin, regrouperBesoins } from '@/lib/besoins'
import {
  BoutonBas,
  BoutonBasLien,
  Etiquette,
  Pastille,
  TitreEcran,
} from '@/components/ui-mooveee'
import { ArrowRight, CalendarDays, Inbox, MessageCircle } from 'lucide-react'

import type { Database } from '@/types/database'
import { messageErreur } from '@/lib/erreurs'
import { lieuPourLeFoyer } from '@/lib/rendezvous'
import { BoutonVocal } from '@/components/BoutonVocal'
import { IllustrationPicto, PictoTrouver } from '@/components/Pictos'

type RequestStatus = Database['public']['Enums']['trip_request_status']
type TripDirection = Database['public']['Enums']['trip_direction']

const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  en_attente: 'En attente de réponse',
  en_discussion: 'En discussion',
  accepte: 'Réservée',
  refuse: 'Refusée',
  annule: 'Annulée',
  expire: 'Expirée',
}

const REQUEST_STATUS_TEINTES: Record<
  RequestStatus,
  'menthe' | 'soleil' | 'peche' | 'lavande'
> = {
  en_attente: 'soleil',
  en_discussion: 'lavande',
  accepte: 'menthe',
  refuse: 'peche',
  annule: 'peche',
  expire: 'peche',
}

// Carte posée sur le fond crème (planches 37, 38 : pas de grande carte
// qui enveloppe la page).
const CARTE =
  'rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] px-4 py-3.5'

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

// Demande envoyée : les détails du trajet d'un autre foyer se lisent
// via hub_trips_view uniquement (interdit n°9).
interface SentRequest {
  id: string
  trip_id: string
  child_id: string
  status: RequestStatus
  message: string | null
  created_at: string
  expires_at: string | null
  children: { first_name: string } | null
}

interface SentTripInfo {
  id: string | null
  direction: TripDirection | null
  scheduled_at: string | null
  origin_label: string | null
  destination_label: string | null
  driver_first_name: string | null
}

// Demande reçue : le trajet appartient à MON foyer (cercle intime), la
// lecture directe de trips est ici légitime. Aucun prénom d'enfant du
// foyer demandeur n'est accessible ni affiché : seul le parent
// demandeur est nommé, via hub_member_profiles.
interface ReceivedRequest {
  id: string
  trip_id: string
  status: RequestStatus
  message: string | null
  created_at: string
  expires_at: string | null
  requester_id: string
  trips: {
    direction: TripDirection
    scheduled_at: string
    origin_label: string | null
    destination_label: string | null
    seats_available: number | null
    hub_id: string | null
    activities: { label: string } | null
  }
}

export const Route = createFileRoute('/_authed/demandes')({
  component: DemandesPage,
})

function DemandesPage() {
  const { user } = useAuth()
  const userId = user?.id ?? null

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [householdId, setHouseholdId] = useState<string | null>(null)
  const [sent, setSent] = useState<Array<SentRequest>>([])
  // Lot 1 (étape 2) : le nom de MON activité sur une demande envoyée,
  // retrouvé sur mon propre trajet (même enfant, même sens, à 3 h près).
  const [activitesEnvoyees, setActivitesEnvoyees] = useState<
    Map<string, string>
  >(new Map())
  const [sentTrips, setSentTrips] = useState<Map<string, SentTripInfo>>(
    new Map(),
  )
  const [received, setReceived] = useState<Array<ReceivedRequest>>([])
  const [requesterNames, setRequesterNames] = useState<Map<string, string>>(
    new Map(),
  )
  // Fenêtre de confiance (Doc1 §12.3) : demandes reçues dont le foyer
  // demandeur n'a encore jamais partagé de trajet avec le nôtre.
  const [firstContactIds, setFirstContactIds] = useState<Set<string>>(new Set())
  // Bulletin de trajet (Doc1 §12.2), côté parent : confirmations de
  // dépôt de MES enfants, clé `${trip_id}|${child_id}`. La RLS ne
  // renvoie que les enfants du foyer.
  const [dropoffs, setDropoffs] = useState<Map<string, string>>(new Map())
  // Document unique (D) : une proposition attend l'accord de mon foyer →
  // « Proposition à valider » plutôt que « En discussion » (lot 1, étape 2).
  const [aRepondre, setARepondre] = useState<Set<string>>(new Set())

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

    const [sentResult, receivedResult] = await Promise.all([
      supabase
        .from('trip_requests')
        .select(
          'id, trip_id, child_id, status, message, created_at, expires_at, children(first_name)',
        )
        .eq('requester_household_id', membership.household_id)
        .order('created_at', { ascending: false }),
      supabase
        .from('trip_requests')
        .select(
          'id, trip_id, status, message, created_at, expires_at, requester_id, trips!inner(household_id, direction, scheduled_at, origin_label, destination_label, seats_available, hub_id, activities(label))',
        )
        .eq('trips.household_id', membership.household_id)
        .order('created_at', { ascending: false }),
    ])

    const firstError = sentResult.error ?? receivedResult.error
    if (firstError || !sentResult.data || !receivedResult.data) {
      setLoadError(messageErreur(firstError))
      setLoading(false)
      return
    }

    // Détails des trajets demandés, via la vue filtrée uniquement.
    const sentTripIds = [...new Set(sentResult.data.map((r) => r.trip_id))]
    const tripInfos = new Map<string, SentTripInfo>()
    if (sentTripIds.length > 0) {
      const { data: viewRows } = await supabase
        .from('hub_trips_view')
        .select(
          'id, direction, scheduled_at, origin_label, destination_label, driver_first_name',
        )
        .in('id', sentTripIds)
      viewRows?.forEach((row) => {
        if (row.id) tripInfos.set(row.id, row)
      })
    }

    const activites = new Map<string, string>()
    const heures = [...tripInfos.values()]
      .map((t) => (t.scheduled_at ? new Date(t.scheduled_at).getTime() : NaN))
      .filter((t) => !Number.isNaN(t))
    const enfants = [...new Set(sentResult.data.map((r) => r.child_id))]
    if (heures.length > 0 && enfants.length > 0) {
      const marge = 3 * 3600_000
      const { data: miens } = await supabase
        .from('trips')
        .select(
          'direction, scheduled_at, activities(label), trip_children!inner(child_id)',
        )
        .eq('household_id', membership.household_id)
        .in('trip_children.child_id', enfants)
        .gte(
          'scheduled_at',
          new Date(Math.min(...heures) - marge).toISOString(),
        )
        .lte(
          'scheduled_at',
          new Date(Math.max(...heures) + marge).toISOString(),
        )
      for (const r of sentResult.data) {
        const t = tripInfos.get(r.trip_id)
        if (!t?.scheduled_at) continue
        const h = new Date(t.scheduled_at).getTime()
        let meilleur: { ecart: number; label: string } | null = null
        for (const m of miens ?? []) {
          if (m.direction !== t.direction || !m.activities?.label) continue
          if (!m.trip_children.some((c) => c.child_id === r.child_id)) continue
          const ecart = Math.abs(new Date(m.scheduled_at).getTime() - h)
          if (ecart <= marge && (!meilleur || ecart < meilleur.ecart)) {
            meilleur = { ecart, label: m.activities.label }
          }
        }
        if (meilleur) activites.set(r.id, meilleur.label)
      }
    }

    // Heure à retenir : celle convenue avec l'autre famille (0044).
    const allTripIds = [
      ...new Set([
        ...sentTripIds,
        ...receivedResult.data.map((r) => r.trip_id),
      ]),
    ]
    if (allTripIds.length > 0) {
      const { data: display } = await supabase.rpc('my_trip_display', {
        p_trips: allTripIds,
      })
      const shownAt = new Map(
        (display ?? []).map((d) => [d.trip_id, d.shown_at]),
      )
      tripInfos.forEach((info, id) => {
        const at = shownAt.get(id)
        if (at) tripInfos.set(id, { ...info, scheduled_at: at })
      })
      receivedResult.data.forEach((r) => {
        const at = shownAt.get(r.trip_id)
        if (at) r.trips.scheduled_at = at
      })
    }

    // Nom du parent demandeur : via hub_member_profiles, jamais users.
    const hubIds = [
      ...new Set(
        receivedResult.data.flatMap((r) =>
          r.trips.hub_id ? [r.trips.hub_id] : [],
        ),
      ),
    ]
    const names = new Map<string, string>()
    if (hubIds.length > 0) {
      const profileResults = await Promise.all(
        hubIds.map((hubId) =>
          supabase.rpc('hub_member_profiles', { p_hub: hubId }),
        ),
      )
      for (const result of profileResults) {
        result.data?.forEach((p) => {
          names.set(
            p.user_id,
            `${p.first_name}${p.last_name ? ` ${p.last_name}` : ''}`,
          )
        })
      }
    }

    // Fenêtre de confiance : uniquement pour les demandes en attente
    // (c'est avant d'accepter que le contact préalable a un sens). La
    // fonction est réservée au foyer conducteur, ce que nous sommes ici.
    const pending = receivedResult.data.filter((r) => r.status === 'en_attente')
    const firstContacts = new Set<string>()
    if (pending.length > 0) {
      const results = await Promise.all(
        pending.map((r) =>
          supabase.rpc('trip_request_first_contact', { p_request: r.id }),
        ),
      )
      results.forEach((result, index) => {
        if (result.data === true) firstContacts.add(pending[index].id)
      })
    }

    // Statut de dépôt : tests du 25/12, l'ancienne table de confirmation
    // ne suit plus les déclarations du jour J (0035). my_trip_display dit
    // si le trajet est terminé (remise déclarée ou arrivée).
    const acceptedSent = sentResult.data.filter((r) => r.status === 'accepte')
    const dropoffMap = new Map<string, string>()
    if (acceptedSent.length > 0) {
      const { data: affichage } = await supabase.rpc('my_trip_display', {
        p_trips: [...new Set(acceptedSent.map((r) => r.trip_id))],
      })
      const termines = new Set(
        (affichage ?? []).filter((d) => d.termine).map((d) => d.trip_id),
      )
      acceptedSent.forEach((r) => {
        if (termines.has(r.trip_id))
          dropoffMap.set(`${r.trip_id}|${r.child_id}`, 'termine')
      })
    }

    const enDiscussion = [...sentResult.data, ...receivedResult.data]
      .filter((r) => r.status === 'en_discussion')
      .map((r) => r.id)
    const attente = new Set<string>()
    if (enDiscussion.length > 0) {
      const { data: props } = await supabase
        .from('trip_request_proposals')
        .select('id, request_id, version, rejected_at')
        .in('request_id', enDiscussion)
      const derniere = new Map<string, { id: string; version: number }>()
      for (const p of props ?? []) {
        if (p.rejected_at) continue
        const d = derniere.get(p.request_id)
        if (!d || p.version > d.version) derniere.set(p.request_id, p)
      }
      const ids = [...derniere.values()].map((p) => p.id)
      if (ids.length > 0) {
        const { data: accords } = await supabase
          .from('trip_request_approvals')
          .select('proposal_id, household_id')
          .in('proposal_id', ids)
        const approuveesParMoi = new Set(
          (accords ?? [])
            .filter((a) => a.household_id === membership.household_id)
            .map((a) => a.proposal_id),
        )
        derniere.forEach((p, requestId) => {
          if (!approuveesParMoi.has(p.id)) attente.add(requestId)
        })
      }
    }

    setHouseholdId(membership.household_id)
    setARepondre(attente)
    setSent(sentResult.data)
    setSentTrips(tripInfos)
    setActivitesEnvoyees(activites)
    setReceived(receivedResult.data)
    setRequesterNames(names)
    setFirstContactIds(firstContacts)
    setDropoffs(dropoffMap)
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

  if (!householdId) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-sm island-shell rounded-3xl p-8">
          <h1 className="display-title text-2xl font-semibold">Les demandes</h1>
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
      <div className="mx-auto w-full max-w-lg space-y-5">
        <TitreEcran
          titre="Les demandes de place"
          sousTitre="Ce que vous recevez, ce que vous avez demandé."
          action={<BoutonVocal />}
        />

        <h2 className="pt-2 text-sm font-semibold text-gray-700">
          Demandes reçues sur mes trajets
        </h2>
        {received.length === 0 ? (
          <p className={`${CARTE} text-sm text-gray-500`}>
            Aucune demande reçue pour le moment.
          </p>
        ) : (
          <ul className="space-y-3">
            {received.map((request) => (
              <ReceivedRequestRow
                key={request.id}
                request={request}
                requesterName={
                  requesterNames.get(request.requester_id) ??
                  'Un parent du cercle'
                }
                firstContact={firstContactIds.has(request.id)}
                aRepondre={aRepondre.has(request.id)}
                onChanged={() => void load()}
              />
            ))}
          </ul>
        )}

        <h2 className="pt-4 text-sm font-semibold text-gray-700">
          Mes demandes envoyées
        </h2>
        {sent.length === 0 ? (
          <div className="space-y-4">
            <p className="text-sm text-gray-500">
              Aucune demande envoyée. Les trajets où une famille offre des
              places sont dans vos cercles.
            </p>
            <IllustrationPicto picto={PictoTrouver} teinte="menthe" />
            {/* La phrase seule obligeait à deviner le chemin : le bouton
                mène là où se trouvent les places (retour du porteur,
                20/10/2026). */}
            <BoutonBasLien to="/hubs" icone={Inbox}>
              Voir les trajets de mes cercles
            </BoutonBasLien>
          </div>
        ) : (
          <ul className="space-y-3">
            {regrouperBesoins(
              sent.map((request) => {
                const trip = sentTrips.get(request.trip_id)
                return {
                  ...request,
                  direction: trip?.direction ?? null,
                  jour: trip?.scheduled_at
                    ? new Date(trip.scheduled_at).toLocaleDateString('en-CA', {
                        timeZone: 'Europe/Brussels',
                      })
                    : null,
                }
              }),
            ).map((besoin) => {
              // Aller et retour d'un même enfant le même jour : un seul
              // besoin, jamais « assuré » tant que les deux places ne
              // sont pas acceptées (défaut signalé par le porteur).
              if (besoin.demandes.length === 2) {
                const etat = etatBesoin(besoin)
                const premiere = besoin.demandes[0]
                return (
                  <li key={besoin.cle} className={CARTE}>
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-bold text-[var(--forest)]">
                        Aller-retour pour{' '}
                        {premiere.children?.first_name ?? 'un enfant'}
                      </p>
                      <Etiquette
                        teinte={
                          etat.code === 'obtenu'
                            ? 'menthe'
                            : etat.code === 'a_trouver'
                              ? 'peche'
                              : 'soleil'
                        }
                        className="shrink-0"
                      >
                        {LIBELLE_BESOIN[etat.code]}
                      </Etiquette>
                    </div>
                    <div className="mt-3 space-y-4 border-l-2 border-[var(--menthe-forte)] pl-3">
                      {besoin.demandes.map((request) => (
                        <SentRequestBody
                          key={request.id}
                          request={request}
                          trip={sentTrips.get(request.trip_id)}
                          dropoffAt={dropoffs.get(
                            `${request.trip_id}|${request.child_id}`,
                          )}
                          aRepondre={aRepondre.has(request.id)}
                          activite={activitesEnvoyees.get(request.id)}
                        />
                      ))}
                    </div>
                  </li>
                )
              }
              const request = besoin.demandes[0]
              return (
                <li key={request.id} className={CARTE}>
                  <SentRequestBody
                    request={request}
                    trip={sentTrips.get(request.trip_id)}
                    dropoffAt={dropoffs.get(
                      `${request.trip_id}|${request.child_id}`,
                    )}
                    aRepondre={aRepondre.has(request.id)}
                    activite={activitesEnvoyees.get(request.id)}
                  />
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </main>
  )
}

function SentRequestBody({
  request,
  trip,
  dropoffAt,
  aRepondre,
  activite,
}: {
  request: SentRequest
  trip: SentTripInfo | undefined
  dropoffAt: string | undefined
  aRepondre: boolean
  activite?: string
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="flex items-start gap-1.5 text-[15px] font-bold leading-snug text-[var(--forest)]">
          <CalendarDays aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          {trip?.scheduled_at
            ? `${formatTripDate(trip.scheduled_at)} · ${trip.direction === 'aller' ? 'aller' : 'retour'}`
            : 'Trajet plus disponible dans le cercle'}
        </p>
        {trip && (
          <p className="text-sm text-gray-600">
            {trip.origin_label} → {trip.destination_label}
            {trip.driver_first_name &&
              ` · Conduit par ${trip.driver_first_name}`}
          </p>
        )}
        <p className="text-sm text-gray-500">
          Pour {request.children?.first_name ?? 'un enfant'}
          {activite && ` · ${activite}`}
          {!activite &&
            trip &&
            ` · ${
              (trip.direction === 'aller'
                ? trip.destination_label
                : trip.origin_label) ?? ''
            }`}
        </p>
        {(request.status === 'en_attente' ||
          request.status === 'en_discussion') &&
          request.expires_at && (
            <p className="text-xs text-gray-500">
              Échéance : {formatTripDate(request.expires_at)}. Aucune place
              n’est réservée pour l’instant.
            </p>
          )}
        {request.status !== 'refuse' &&
          request.status !== 'annule' &&
          request.status !== 'expire' && (
            <Link
              to="/demande/$id"
              params={{ id: request.id }}
              className="mt-2 inline-block rounded-full bg-[var(--menthe)] px-3.5 py-1.5 text-sm font-semibold text-[var(--forest)] no-underline"
            >
              {request.status === 'accepte'
                ? 'Voir le récapitulatif'
                : request.status === 'en_discussion'
                  ? 'Ouvrir le dossier'
                  : 'Suivre ou retirer la demande'}
            </Link>
          )}
        {request.status === 'accepte' &&
          (dropoffAt ? (
            <p className="mt-1 text-sm font-medium text-green-700">
              Trajet terminé : l’enfant a été déposé.
            </p>
          ) : (
            <p className="mt-1 text-sm text-gray-500">
              Dépôt : déclaré par le conducteur le jour du trajet.
            </p>
          ))}
      </div>
      <Etiquette
        teinte={aRepondre ? 'peche' : REQUEST_STATUS_TEINTES[request.status]}
        className="shrink-0"
      >
        {aRepondre
          ? 'Proposition à valider'
          : REQUEST_STATUS_LABELS[request.status]}
      </Etiquette>
    </div>
  )
}

function ReceivedRequestRow({
  request,
  requesterName,
  firstContact,
  aRepondre,
  onChanged,
}: {
  request: ReceivedRequest
  requesterName: string
  firstContact: boolean
  aRepondre: boolean
  onChanged: () => void
}) {
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Ouvrir la discussion (planches 29 et 31) : ne réserve rien. La
  // réservation n'a lieu qu'au double accord sur une même proposition,
  // dans le dossier de la demande (0034). Interdit n°4 : rien ne passe
  // en réservé sans l'accord explicite du conducteur.
  async function accept() {
    setError(null)
    setSubmitting(true)

    const { error: rpcError } = await supabase.rpc(
      'open_trip_request_discussion',
      { p_request: request.id },
    )

    if (rpcError) {
      setError(messageErreur(rpcError))
      setSubmitting(false)
      // La transaction a été annulée côté base : on recharge pour
      // afficher l'état réel, jamais un état optimiste.
      onChanged()
      return
    }

    setSubmitting(false)
    onChanged()
  }

  // Document unique (C) : refuser une famille demande confirmation.
  const [confirmerRefus, setConfirmerRefus] = useState(false)

  async function refuse() {
    setConfirmerRefus(false)
    setError(null)
    setSubmitting(true)

    const { error: refuseError } = await supabase.rpc('refuse_trip_request', {
      p_request: request.id,
    })

    if (refuseError) {
      setError(messageErreur(refuseError))
      setSubmitting(false)
      onChanged()
      return
    }

    setSubmitting(false)
    onChanged()
  }

  const trip = request.trips

  return (
    <li className={CARTE}>
      <div className="flex items-start gap-3">
        <Pastille initiale={requesterName.charAt(0)} teinte="menthe" />
        <div className="min-w-0 flex-1">
          <p className="font-bold leading-snug text-[var(--forest)]">
            {requesterName}
            {trip.activities?.label && ` · ${trip.activities.label}`}
          </p>
          <p className="mt-0.5 flex items-start gap-1.5 text-sm text-gray-700">
            <CalendarDays aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
            {formatTripDate(trip.scheduled_at)} ·{' '}
            {trip.direction === 'aller' ? 'aller' : 'retour'}
          </p>
          <p className="text-sm text-gray-600">
            {/* Mon propre trajet, vu par mon foyer : « Maison » (26/12). */}
            {lieuPourLeFoyer(trip.origin_label)} →{' '}
            {lieuPourLeFoyer(trip.destination_label)}
          </p>
          <p className="mt-1 text-sm text-gray-700">
            {requesterName} demande une place pour un enfant.
          </p>
          {request.message && (
            <p className="mt-1 rounded-xl bg-[var(--peche-douce)] p-2 text-sm text-gray-700">
              « {request.message} »
            </p>
          )}
        </div>
        {request.status !== 'en_attente' && (
          <Etiquette
            teinte={
              aRepondre ? 'peche' : REQUEST_STATUS_TEINTES[request.status]
            }
            className="shrink-0"
          >
            {aRepondre
              ? 'Proposition à valider'
              : REQUEST_STATUS_LABELS[request.status]}
          </Etiquette>
        )}
      </div>

      {request.status === 'en_attente' && request.expires_at && (
        <p className="mt-3 text-xs text-gray-600">
          À traiter avant le {formatTripDate(request.expires_at)}. Ouvrir la
          discussion ne réserve rien ; refuser ne demande aucun motif.
        </p>
      )}

      {(request.status === 'en_discussion' || request.status === 'accepte') && (
        <div className="mt-3">
          <Link
            to="/demande/$id"
            params={{ id: request.id }}
            className="btn-lagoon flex w-full items-center justify-between rounded-[20px] px-5 py-3 text-left text-base no-underline"
          >
            <span className="flex items-center gap-3">
              <MessageCircle aria-hidden className="h-6 w-6" />
              {request.status === 'accepte'
                ? 'Voir le récapitulatif'
                : 'Ouvrir le dossier'}
            </span>
            <ArrowRight aria-hidden className="h-5 w-5" />
          </Link>
        </div>
      )}

      {request.status === 'en_attente' && firstContact && (
        <p className="mt-3 rounded-xl bg-[var(--menthe)] p-3 text-sm text-[var(--forest)]">
          Ce serait le premier trajet entre votre foyer et celui de{' '}
          {requesterName}. Prenez contact avant le trajet pour faire
          connaissance et convenir des détails — rien ne presse, vous restez
          libre d’accepter ou non.
        </p>
      )}

      {request.status === 'en_attente' && (
        <div className="mt-4 space-y-3">
          <BoutonBas
            onClick={() => void accept()}
            disabled={submitting}
            icone={MessageCircle}
          >
            {submitting ? 'Un instant…' : 'Ouvrir la discussion'}
          </BoutonBas>
          {confirmerRefus ? (
            <div className="space-y-2 rounded-2xl bg-[var(--peche-douce)] p-3 text-sm text-gray-700">
              <p>
                Refuser la demande de {requesterName} ? La famille sera prévenue
                que la place n’est pas disponible.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void refuse()}
                  disabled={submitting}
                  className="rounded-2xl border-[1.5px] border-[var(--peche)] bg-white px-4 py-2 text-sm font-semibold text-[#b4452b] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Oui, refuser
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmerRefus(false)}
                  className="btn-ghost px-4 py-2 text-sm"
                >
                  Annuler
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmerRefus(true)}
              disabled={submitting}
              className="w-full rounded-2xl border-[1.5px] border-[var(--peche)] px-4 py-2.5 text-sm font-semibold text-[#b4452b] hover:bg-[var(--peche-douce)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              Refuser
            </button>
          )}
        </div>
      )}

      {error && (
        <p className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
    </li>
  )
}
