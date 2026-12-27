import { useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { fromBrusselsWallClock, toBrusselsWallClock } from '@/lib/trips'

import type { FormEvent } from 'react'
import type { Database } from '@/types/database'
import { detailChangements } from '@/lib/proposition'
import { estDomicile, lieuSansDomicile } from '@/lib/rendezvous'
import {
  BoutonBas,
  Etiquette,
  IconeStatut,
  Pastille,
  TitreEcran,
} from '@/components/ui-mooveee'
import {
  CalendarDays,
  Car,
  CircleCheck,
  Clock3,
  ClipboardList,
  MessageCircle,
  Send,
  UserCheck,
} from 'lucide-react'
import { messageErreur } from '@/lib/erreurs'

// Carte posée sur le fond crème (planches 37 à 46).
const CARTE =
  'rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4'
const BOUTON_REFUS =
  'w-full rounded-2xl border-[1.5px] border-[var(--peche)] px-4 py-2.5 text-sm font-semibold text-[#b4452b] hover:bg-[var(--peche-douce)] disabled:opacity-60'

// Dossier d'une demande de place (planches 29 à 37, docs/13).
// Demande → discussion → proposition versionnée → accord des deux
// familles sur la MÊME version → réservation par le serveur. Rien n'est
// réservé avant ; l'écran le répète à chaque étape.
// Côté demandeur, le trajet se lit via hub_trips_view (interdit n°9).

type RequestStatus = Database['public']['Enums']['trip_request_status']

export const Route = createFileRoute('/_authed/demande/$id')({
  component: DemandePage,
})

interface Requete {
  id: string
  trip_id: string
  child_id: string
  status: RequestStatus
  message: string | null
  expires_at: string | null
  requester_id: string
  requester_household_id: string
}

interface TrajetInfo {
  direction: 'aller' | 'retour' | null
  scheduled_at: string | null
  origin_label: string | null
  destination_label: string | null
  hub_id: string | null
}

interface Proposition {
  id: string
  version: number
  author_id: string
  pickup_label: string
  pickup_at: string
  dropoff_label: string
  receiver_name: string
  dropoff_mode: string | null
  booster: string
  emergency: string
  note: string | null
  created_at: string
  relay_label: string | null
  relay_at: string | null
  relay_adult: string | null
  rejected_at: string | null
}

interface Message {
  id: string
  author_id: string
  body: string
  created_at: string
}

const LIBELLE_SIEGE: Record<string, string> = {
  non_requis: 'Pas de rehausseur nécessaire',
  fourni_par_conducteur: 'Rehausseur fourni par le conducteur',
  fourni_par_famille: 'Rehausseur fourni par la famille de l’enfant',
}

function dateLongue(iso: string): string {
  return new Date(iso).toLocaleString('fr-BE', {
    timeZone: 'Europe/Brussels',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// Valeur d'un <input type="datetime-local"> en heure bruxelloise.
function versChampLocal(iso: string): string {
  const w = toBrusselsWallClock(new Date(iso))
  const p = (n: number) => String(n).padStart(2, '0')
  return `${w.y}-${p(w.m)}-${p(w.d)}T${p(w.hh)}:${p(w.mm)}`
}

function depuisChampLocal(v: string): string {
  const [date, heure] = v.split('T')
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = heure.split(':').map(Number)
  return fromBrusselsWallClock({ y, m, d, hh, mm }).toISOString()
}

function DemandePage() {
  const { id } = Route.useParams()
  const { user } = useAuth()
  const userId = user?.id ?? null

  const [loading, setLoading] = useState(true)
  const [erreur, setErreur] = useState<string | null>(null)
  const [req, setReq] = useState<Requete | null>(null)
  const [trajet, setTrajet] = useState<TrajetInfo | null>(null)
  const [monFoyer, setMonFoyer] = useState<string | null>(null)
  const [propositions, setPropositions] = useState<Array<Proposition>>([])
  const [accords, setAccords] = useState<
    Array<{ proposal_id: string; household_id: string }>
  >([])
  const [messages, setMessages] = useState<Array<Message>>([])
  const [noms, setNoms] = useState<Map<string, string>>(new Map())
  const [action, setAction] = useState(false)
  const [erreurAction, setErreurAction] = useState<string | null>(null)
  // Document unique (C) : le conducteur voit si l'enfant a besoin d'un
  // rehausseur (0046, sans lire la fiche de l'enfant).
  const [rehausseur, setRehausseur] = useState<boolean | null>(null)
  const [confirmerRefus, setConfirmerRefus] = useState(false)

  const charger = useCallback(async () => {
    if (!userId) return
    const { data: membre } = await supabase
      .from('household_members')
      .select('household_id')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle()
    const { data: r, error: e } = await supabase
      .from('trip_requests')
      .select(
        'id, trip_id, child_id, status, message, expires_at, requester_id, requester_household_id',
      )
      .eq('id', id)
      .maybeSingle()
    if (e || !r) {
      setErreur(e ? messageErreur(e) : 'Demande introuvable.')
      setLoading(false)
      return
    }
    const demandeur = r.requester_household_id === membre?.household_id
    const { data: besoin } = await supabase.rpc('trip_request_child_booster', {
      p_request: r.id,
    })
    setRehausseur(typeof besoin === 'boolean' ? besoin : null)

    // Demandeur : vue filtrée du hub. Conducteur : son propre trajet.
    let info: TrajetInfo | null = null
    if (demandeur) {
      const { data } = await supabase
        .from('hub_trips_view')
        .select(
          'direction, scheduled_at, origin_label, destination_label, hub_id',
        )
        .eq('id', r.trip_id)
        .maybeSingle()
      info = data
    } else {
      const { data } = await supabase
        .from('trips')
        .select(
          'direction, scheduled_at, origin_label, destination_label, hub_id, departure_zone, meeting_points(label)',
        )
        .eq('id', r.trip_id)
        .maybeSingle()
      // Ce que l'autre famille voit (hub_trips_view, 0046) : jamais
      // « Domicile », le point de rendez-vous ou la commune acceptée.
      if (data) {
        const point = data.meeting_points?.label ?? null
        info = {
          direction: data.direction,
          scheduled_at: data.scheduled_at,
          hub_id: data.hub_id,
          origin_label: lieuSansDomicile(
            data.origin_label,
            point,
            data.departure_zone,
          ),
          destination_label: lieuSansDomicile(
            data.destination_label,
            point,
            data.departure_zone,
          ),
        }
      }
    }
    // Heure à retenir : celle convenue avec l'autre famille (0044).
    if (info) {
      const { data: display } = await supabase.rpc('my_trip_display', {
        p_trips: [r.trip_id],
      })
      const shown = display?.at(0)?.shown_at
      if (shown) info = { ...info, scheduled_at: shown }
    }

    const [propsRes, msgsRes] = await Promise.all([
      supabase
        .from('trip_request_proposals')
        .select(
          'id, version, author_id, pickup_label, pickup_at, dropoff_label, receiver_name, dropoff_mode, booster, emergency, note, created_at, relay_label, relay_at, relay_adult, rejected_at',
        )
        .eq('request_id', id)
        .order('version', { ascending: false }),
      supabase
        .from('messages')
        .select('id, author_id, body, created_at')
        .eq('trip_request_id', id)
        .order('created_at'),
    ])
    const props = propsRes.data ?? []
    let acc: Array<{ proposal_id: string; household_id: string }> = []
    if (props.length > 0) {
      const { data } = await supabase
        .from('trip_request_approvals')
        .select('proposal_id, household_id')
        .in(
          'proposal_id',
          props.map((p) => p.id),
        )
      acc = data ?? []
    }

    // Prénoms : via hub_member_profiles, jamais users en direct.
    const n = new Map<string, string>()
    if (info?.hub_id) {
      const { data } = await supabase.rpc('hub_member_profiles', {
        p_hub: info.hub_id,
      })
      data?.forEach((p) => n.set(p.user_id, p.first_name))
    }

    setReq(r)
    setTrajet(info)
    setMonFoyer(membre?.household_id ?? null)
    setPropositions(props)
    setAccords(acc)
    setMessages(msgsRes.data ?? [])
    setNoms(n)
    setLoading(false)
  }, [id, userId])

  useEffect(() => {
    void charger()
  }, [charger])

  async function appeler(
    fn:
      | 'open_trip_request_discussion'
      | 'refuse_trip_request'
      | 'withdraw_trip_request',
  ) {
    setErreurAction(null)
    setAction(true)
    const { error } = await supabase.rpc(fn, { p_request: id })
    setAction(false)
    if (error) setErreurAction(messageErreur(error))
    // Toujours relire l'état réel : jamais d'état optimiste après un échec.
    void charger()
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-gray-500">Chargement…</p>
      </div>
    )
  }
  if (erreur || !req) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-sm island-shell rounded-3xl p-8">
          <p className="text-sm text-gray-700">{erreur}</p>
          <Link to="/demandes" className="mt-4 inline-block underline">
            Retour aux demandes
          </Link>
        </div>
      </main>
    )
  }

  const demandeur = req.requester_household_id === monFoyer
  const ouverte = req.status === 'en_attente' || req.status === 'en_discussion'
  // Plan en vigueur = dernière version approuvée par les deux foyers.
  // En attente = dernière version ouverte, plus récente (planches 55-57).
  const nbAccords = (pid: string) =>
    accords.filter((a) => a.proposal_id === pid).length
  const enVigueur =
    propositions.find((x) => !x.rejected_at && nbAccords(x.id) >= 2) ?? null
  const enAttente =
    propositions.find(
      (x) =>
        !x.rejected_at &&
        nbAccords(x.id) < 2 &&
        (!enVigueur || x.version > enVigueur.version),
    ) ?? null
  const derniere = enAttente ?? enVigueur
  const accordsAttente = enAttente
    ? accords.filter((a) => a.proposal_id === enAttente.id)
    : []
  const jaiApprouve = accordsAttente.some((a) => a.household_id === monFoyer)
  const autreApprouve = accordsAttente.some((a) => a.household_id !== monFoyer)

  const ETAPES = [
    { cle: 'demande', label: 'Demande' },
    { cle: 'discussion', label: 'Discussion' },
    { cle: 'proposition', label: 'Proposition' },
    { cle: 'reserve', label: 'Réservé' },
  ]
  const etapeCourante =
    req.status === 'accepte'
      ? 3
      : derniere && req.status === 'en_discussion'
        ? 2
        : req.status === 'en_discussion'
          ? 1
          : 0

  return (
    <main className="min-h-screen px-4 py-8">
      <div className="mx-auto w-full max-w-lg space-y-5">
        <div>
          <Link to="/demandes" className="text-sm text-gray-600 underline">
            ← Demandes
          </Link>
          <div className="mt-2">
            <TitreEcran
              titre={demandeur ? 'Ma demande de place' : 'Demande reçue'}
            />
          </div>
        </div>

        {trajet?.scheduled_at && (
          <section className="island-shell relative mt-3 rounded-3xl p-5 pt-7">
            <Etiquette
              teinte={trajet.direction === 'aller' ? 'menthe' : 'soleil'}
              className="absolute -top-3 left-5 px-3.5 py-1 text-sm"
            >
              {trajet.direction === 'aller' ? 'Aller' : 'Retour'}
            </Etiquette>
            <div className="flex items-center gap-4">
              <Pastille icone={Car} teinte="peche" taille="lg" />
              <div className="min-w-0 flex-1 border-l-2 border-[var(--menthe-forte)] pl-4">
                <p className="font-bold leading-snug text-[var(--forest)]">
                  {trajet.origin_label} → {trajet.destination_label}
                </p>
                <p className="mt-1 flex items-start gap-1.5 text-sm text-gray-700">
                  <CalendarDays
                    aria-hidden
                    className="mt-0.5 h-4 w-4 shrink-0"
                  />
                  {dateLongue(trajet.scheduled_at)}
                </p>
              </div>
            </div>
          </section>
        )}

        <ol className="flex gap-1" aria-label="Avancement">
          {ETAPES.map((e, i) => (
            <li
              key={e.cle}
              className="flex-1 text-center text-[11px] font-medium"
              aria-current={i === etapeCourante ? 'step' : undefined}
            >
              <span
                className="mb-1 block h-1.5 rounded-full"
                style={{
                  background:
                    i <= etapeCourante && ouverte !== false
                      ? 'var(--turquoise)'
                      : req.status === 'accepte'
                        ? 'var(--turquoise)'
                        : 'var(--bordure)',
                }}
              />
              {e.label}
            </li>
          ))}
        </ol>

        <EtatDemande
          statut={req.status}
          echeance={req.expires_at}
          demandeur={demandeur}
          aApprouver={Boolean(enAttente) && !jaiApprouve}
          attenteAutre={Boolean(enAttente) && jaiApprouve && !autreApprouve}
          modification={req.status === 'accepte'}
        />

        {rehausseur !== null && (
          <p className="rounded-2xl bg-[var(--carte)] p-3 text-sm text-gray-700">
            {rehausseur ? (
              <strong>L’enfant a besoin d’un rehausseur.</strong>
            ) : (
              'L’enfant n’a pas besoin de rehausseur.'
            )}
          </p>
        )}

        {req.message && (
          <p className="rounded-2xl bg-[var(--peche-douce)] p-3 text-sm text-gray-700">
            Message de la demande : « {req.message} »
          </p>
        )}

        <div className="space-y-3">
          {!demandeur && req.status === 'en_attente' && (
            <BoutonBas
              disabled={action}
              onClick={() => void appeler('open_trip_request_discussion')}
              icone={MessageCircle}
            >
              Ouvrir la discussion
            </BoutonBas>
          )}
          {!demandeur && ouverte && !confirmerRefus && (
            <button
              type="button"
              disabled={action}
              onClick={() => setConfirmerRefus(true)}
              className={BOUTON_REFUS}
            >
              Refuser
            </button>
          )}
          {!demandeur && ouverte && confirmerRefus && (
            <div className="space-y-2 rounded-2xl bg-[var(--peche-douce)] p-3 text-sm text-gray-700">
              <p>
                Refuser cette demande ? La famille sera prévenue que la place
                n’est pas disponible.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={action}
                  onClick={() => {
                    setConfirmerRefus(false)
                    void appeler('refuse_trip_request')
                  }}
                  className={BOUTON_REFUS}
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
          )}
          {demandeur && ouverte && (
            <button
              type="button"
              disabled={action}
              onClick={() => void appeler('withdraw_trip_request')}
              className="w-full btn-ghost px-4 py-2.5 text-sm"
            >
              Retirer ma demande
            </button>
          )}
        </div>
        {erreurAction && (
          <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
            {erreurAction}
          </p>
        )}

        {req.status === 'accepte' && (
          <Link
            to="/trajet/$id"
            params={{ id: req.trip_id }}
            className="block rounded-2xl border-[1.5px] border-[var(--turquoise)] bg-[var(--menthe)] p-4 text-center text-sm font-bold text-[var(--forest)] no-underline"
          >
            Ouvrir la fiche du trajet (jour J)
          </Link>
        )}

        {(req.status === 'en_discussion' || req.status === 'accepte') && (
          <PanneauProposition
            requestId={req.id}
            childId={req.child_id}
            demandeur={demandeur}
            statut={req.status}
            trajet={trajet}
            enVigueur={enVigueur}
            enAttente={enAttente}
            historique={propositions.filter(
              (x) => x.id !== enVigueur?.id && x.id !== enAttente?.id,
            )}
            jaiApprouve={jaiApprouve}
            autreApprouve={autreApprouve}
            onChange={() => void charger()}
          />
        )}

        {req.status === 'accepte' && <RelationFamille requestId={req.id} />}

        {(req.status === 'en_discussion' || req.status === 'accepte') && (
          <Discussion
            requestId={req.id}
            userId={userId}
            messages={messages}
            noms={noms}
            onEnvoye={() => void charger()}
          />
        )}
      </div>
    </main>
  )
}

function EtatDemande({
  statut,
  echeance,
  demandeur,
  aApprouver,
  attenteAutre,
  modification,
}: {
  statut: RequestStatus
  echeance: string | null
  demandeur: boolean
  aApprouver: boolean
  attenteAutre: boolean
  modification: boolean
}) {
  const texte: Record<RequestStatus, string> = {
    en_attente: demandeur
      ? 'Le conducteur n’a pas encore répondu. Aucune place n’est réservée.'
      : 'Une famille souhaite échanger avec vous. Ouvrir la discussion ne réserve rien.',
    en_discussion:
      'Discussion ouverte. Rien n’est réservé tant que les deux familles n’ont pas approuvé la même proposition.',
    accepte:
      'Réservé : les deux familles ont approuvé la même proposition et la place a été retenue.',
    refuse:
      'Demande non retenue. Le besoin reste ouvert : cherchez une autre place.',
    annule: 'Demande retirée.',
    expire:
      'Demande expirée sans réservation. Aucune place n’est bloquée ; le besoin peut être relancé.',
  }
  // Tests du 25/12 : à l'étape Proposition, le bandeau dit ce qu'il faut
  // faire, pas « Discussion ouverte ».
  const principal = aApprouver
    ? modification
      ? 'Un changement vous attend : dites si ça vous va.'
      : 'Une proposition vous attend : approuvez-la pour réserver.'
    : attenteAutre
      ? 'Votre accord est donné. En attente de l’autre famille.'
      : texte[statut]
  return (
    <div className={`${CARTE} flex items-center gap-3`}>
      <Pastille
        icone={
          statut === 'accepte' && !aApprouver && !attenteAutre
            ? CircleCheck
            : Clock3
        }
        teinte={
          statut === 'accepte' && !aApprouver && !attenteAutre
            ? 'menthe'
            : 'soleil'
        }
      />
      <div className="min-w-0 flex-1 text-sm text-[var(--forest)]">
        <p className="font-semibold">{principal}</p>
        {aApprouver && (
          <a
            href="#proposition"
            className="mt-2 inline-block rounded-xl bg-[var(--forest)] px-3 py-1.5 text-sm font-semibold text-white"
          >
            {modification ? 'Voir le changement' : 'Voir et approuver'}
          </a>
        )}
        {(statut === 'en_attente' || statut === 'en_discussion') &&
          echeance && (
            <p className="mt-1 text-gray-600">
              Échéance : {dateLongue(echeance)}
            </p>
          )}
      </div>
      <IconeStatut
        statut={
          statut === 'accepte' && !aApprouver && !attenteAutre
            ? 'ok'
            : statut === 'en_attente' || statut === 'en_discussion'
              ? 'attente'
              : 'info'
        }
      />
    </div>
  )
}

// Lot 3 (étape 2) : à qui ou où l'enfant est déposé.
type ModeDepot = 'adulte' | 'lieu' | 'seul'

function modeDepot(p: {
  dropoff_mode: string | null
  receiver_name: string
}): ModeDepot {
  if (p.dropoff_mode === 'lieu' || p.dropoff_mode === 'seul')
    return p.dropoff_mode
  if (p.dropoff_mode === 'adulte' || p.receiver_name.trim().length >= 2)
    return 'adulte'
  return 'lieu'
}

function libelleDepot(p: {
  dropoff_mode: string | null
  receiver_name: string
}): string {
  const mode = modeDepot(p)
  if (mode === 'seul') return 'Il rentre seul, il a la clé'
  if (mode === 'lieu')
    return p.receiver_name.trim()
      ? `Déposé au lieu convenu, accueilli par ${p.receiver_name}`
      : 'Déposé au lieu convenu (club, école…)'
  return `Remis à ${p.receiver_name}`
}

function RecapProposition({ p }: { p: Proposition }) {
  return (
    <dl className="mt-3 space-y-2 text-sm">
      <Ligne titre="Prise en charge">
        {p.pickup_label}, {dateLongue(p.pickup_at)}
      </Ligne>
      {p.relay_label && p.relay_at && (
        <Ligne titre="Relais">
          {p.relay_label}, {dateLongue(p.relay_at)} · l’enfant est repris par{' '}
          {p.relay_adult}
        </Ligne>
      )}
      <Ligne titre="Arrivée">{p.dropoff_label}</Ligne>
      <Ligne titre="Dépôt">{libelleDepot(p)}</Ligne>
      <Ligne titre="Siège">{LIBELLE_SIEGE[p.booster] ?? p.booster}</Ligne>
      <Ligne titre="En cas d’urgence">{p.emergency}</Ligne>
      {p.note && <Ligne titre="Note">{p.note}</Ligne>}
    </dl>
  )
}

// Planche 67 : ce qui change, en toutes lettres, avant d'approuver.
function Changements({
  avant,
  apres,
}: {
  avant: Proposition
  apres: Proposition
}) {
  const liste = detailChangements(avant, apres)
  return (
    <div className="mt-3 rounded-xl bg-[#fbe3a0] p-3 text-sm font-semibold text-[var(--forest)]">
      {liste.length === 0 ? (
        <p>Aucune différence avec le plan actuel.</p>
      ) : (
        <>
          <p>Ce qui change :</p>
          <ul className="mt-1 space-y-0.5">
            {liste.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

function PanneauProposition({
  requestId,
  childId,
  demandeur,
  statut,
  trajet,
  enVigueur,
  enAttente,
  historique,
  jaiApprouve,
  autreApprouve,
  onChange,
}: {
  requestId: string
  childId: string
  demandeur: boolean
  statut: RequestStatus
  trajet: TrajetInfo | null
  enVigueur: Proposition | null
  enAttente: Proposition | null
  historique: Array<Proposition>
  jaiApprouve: boolean
  autreApprouve: boolean
  onChange: () => void
}) {
  const [formOuvert, setFormOuvert] = useState(false)
  const [action, setAction] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const reserve = statut === 'accepte'

  async function appeler(
    fn:
      | 'approve_trip_request_proposal'
      | 'withdraw_trip_request_approval'
      | 'reject_trip_request_proposal',
  ) {
    if (!enAttente) return
    setErreur(null)
    setMessage(null)
    setAction(true)
    const { data: brut, error } = await supabase.rpc(fn, {
      p_proposal: enAttente.id,
    })
    // Seule l'approbation renvoie un état ('reserve', 'modification_acceptee').
    const data = brut as unknown as string | null
    setAction(false)
    if (error) setErreur(messageErreur(error))
    else if (data === 'reserve') setMessage('Réservé : la place est retenue.')
    else if (data === 'modification_acceptee')
      setMessage('Modification acceptée : c’est maintenant le plan en vigueur.')
    onChange()
  }

  return (
    <div className="space-y-4">
      {enVigueur && (
        <section className={CARTE}>
          <h2 className="display-title text-xl">Plan en vigueur</h2>
          <p className="mt-1 text-xs text-gray-500">
            Approuvé par les deux familles.
          </p>
          <RecapProposition p={enVigueur} />
        </section>
      )}

      {enAttente ? (
        <section id="proposition" className={CARTE}>
          <h2 className="display-title text-xl">
            {reserve ? 'Changement à confirmer' : 'Trajet à valider'}
          </h2>
          <p className="mt-1 text-lg font-bold text-[var(--forest)]">
            {dateLongue(enAttente.pickup_at)}
          </p>
          <p className="mt-0.5 text-xs text-gray-500">
            Proposée le {dateLongue(enAttente.created_at)}
            {reserve &&
              ' · tant que les deux familles ne l’ont pas approuvé, le plan actuel reste valable.'}
          </p>
          {enVigueur && <Changements avant={enVigueur} apres={enAttente} />}
          <RecapProposition p={enAttente} />
          <div className="mt-4 border-t border-[var(--bordure)] pt-3 text-sm">
            <p className="space-y-2">
              <span className="flex items-center gap-2">
                <IconeStatut
                  statut={jaiApprouve ? 'ok' : 'attente'}
                  libelle={jaiApprouve ? 'donné' : 'attendu'}
                />
                Votre accord :{' '}
                <strong>{jaiApprouve ? 'donné' : 'attendu'}</strong>
              </span>
              <span className="flex items-center gap-2">
                <IconeStatut
                  statut={autreApprouve ? 'ok' : 'attente'}
                  libelle={autreApprouve ? 'donné' : 'attendu'}
                />
                Autre famille :{' '}
                <strong>{autreApprouve ? 'donné' : 'attendu'}</strong>
              </span>
            </p>
            <div className="mt-4 space-y-3">
              {!jaiApprouve ? (
                <BoutonBas
                  disabled={action}
                  onClick={() => void appeler('approve_trip_request_proposal')}
                  icone={CircleCheck}
                >
                  {reserve
                    ? 'Ça me va'
                    : autreApprouve
                      ? 'Approuver et réserver'
                      : 'Approuver cette version'}
                </BoutonBas>
              ) : (
                <button
                  type="button"
                  disabled={action}
                  onClick={() => void appeler('withdraw_trip_request_approval')}
                  className="w-full btn-ghost px-4 py-2.5 text-sm"
                >
                  Retirer mon accord
                </button>
              )}
              {!jaiApprouve && (
                <button
                  type="button"
                  disabled={action}
                  onClick={() => void appeler('reject_trip_request_proposal')}
                  className={BOUTON_REFUS}
                >
                  {reserve ? 'Ça ne me va pas' : 'Ne pas retenir'}
                </button>
              )}
            </div>
          </div>
        </section>
      ) : (
        !enVigueur && (
          <section className={CARTE}>
            <h2 className="display-title text-xl">Proposition</h2>
            <p className="mt-2 text-sm text-gray-600">
              Aucune proposition pour l’instant. Une fois d’accord dans la
              discussion, l’une des deux familles reporte les conditions ici :
              c’est ce récapitulatif, et lui seul, que les deux approuvent.
            </p>
          </section>
        )
      )}

      {erreur && (
        <p className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-800">
          {erreur}
        </p>
      )}
      {message && (
        <p className="mt-3 rounded-md bg-green-50 p-3 text-sm text-green-800">
          {message}
        </p>
      )}

      {formOuvert ? (
        <FormulaireProposition
          requestId={requestId}
          childId={childId}
          demandeur={demandeur}
          base={enAttente ?? enVigueur}
          trajet={trajet}
          onFait={() => {
            setFormOuvert(false)
            onChange()
          }}
          onAnnuler={() => setFormOuvert(false)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setFormOuvert(true)}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--menthe)] px-4 py-3 text-sm font-bold text-[var(--forest)]"
        >
          <ClipboardList aria-hidden className="h-5 w-5" />
          {enVigueur || enAttente
            ? 'Proposer une modification'
            : 'Faire une proposition'}
        </button>
      )}

      {historique.length > 0 && (
        <details className={`${CARTE} text-sm text-gray-600`}>
          <summary>Historique ({historique.length})</summary>
          <ul className="mt-2 space-y-1">
            {historique.map((x) => (
              <li key={x.id}>
                Version {x.version}
                {x.rejected_at ? ' (close)' : ''} : {x.pickup_label},{' '}
                {dateLongue(x.pickup_at)} → {x.dropoff_label}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

// Planches 59 à 61 : garder un lien facultatif avec l'autre famille, ou la
// bloquer. Un lien ne réserve rien et n'ouvre aucun calendrier ; un
// blocage n'est jamais montré au foyer bloqué.
function RelationFamille({ requestId }: { requestId: string }) {
  const [fait, setFait] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [confirmerBlocage, setConfirmerBlocage] = useState(false)
  // Décision b (26/12) : un trajet réservé avec cette famille est annulé
  // au moment du blocage ; on le dit avant de confirmer.
  const [reserves, setReserves] = useState(0)
  useEffect(() => {
    if (!confirmerBlocage) return
    void supabase
      .rpc('reserved_trips_with_counterpart', { p_request: requestId })
      .then(({ data }) => setReserves(typeof data === 'number' ? data : 0))
  }, [confirmerBlocage, requestId])
  // Tests du 25/12 : après rechargement, la page se souvient du blocage.
  const [dejaBloquee, setDejaBloquee] = useState(false)
  useEffect(() => {
    void supabase
      .rpc('request_counterpart_blocked_by_me', { p_request: requestId })
      .then(({ data }) => setDejaBloquee(data === true))
  }, [requestId])

  async function appeler(
    fn: 'propose_family_link' | 'block_household_from_request',
  ) {
    setErreur(null)
    const { error } = await supabase.rpc(fn, { p_request: requestId })
    if (error) setErreur(messageErreur(error))
    else
      setFait(
        fn === 'propose_family_link'
          ? 'Lien proposé. L’autre famille peut l’accepter, le refuser ou laisser pour plus tard.'
          : `Famille bloquée. Aucune de vos deux familles ne voit plus les trajets de l’autre ni ne peut lui demander de place. Elle n’est pas prévenue.${reserves > 0 ? ' Le trajet réservé est annulé ; l’autre famille lit seulement « Trajet annulé ».' : ''} Pour débloquer : Mon foyer, rubrique « Familles liées et bloquées ».`,
      )
  }

  return (
    <div className={`${CARTE} text-sm`}>
      <h2 className="display-title text-xl">Et après ce trajet ?</h2>
      {dejaBloquee && !fait ? (
        <p className="mt-2 text-gray-700">
          Famille bloquée · pour débloquer : Mon foyer, rubrique « Familles
          liées et bloquées ».
        </p>
      ) : fait ? (
        <p className="mt-2 text-gray-700">{fait}</p>
      ) : (
        <>
          <p className="mt-1 text-gray-600">
            Un lien permet de vous retrouver plus facilement pour une prochaine
            demande. Il ne réserve rien et n’ouvre pas votre calendrier.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void appeler('propose_family_link')}
              className="btn-ghost px-3.5 py-2 text-sm"
            >
              <UserCheck aria-hidden className="mr-1.5 inline h-4 w-4" />
              Garder un lien avec cette famille
            </button>
            {confirmerBlocage ? (
              <div className="w-full space-y-2 rounded-2xl bg-[var(--peche-douce)] p-3">
                <p className="text-gray-700">
                  Bloquer cette famille ? Tant que le blocage dure, aucune de
                  vos deux familles ne voit les trajets de l’autre ni ne peut
                  lui demander de place. Elle n’est pas prévenue. Seul votre
                  foyer peut débloquer, depuis Mon foyer.
                </p>
                {reserves > 0 && (
                  <p className="font-semibold text-[#b4452b]">
                    {reserves === 1
                      ? 'Un trajet est réservé avec cette famille. Il sera annulé.'
                      : `${reserves} trajets sont réservés avec cette famille. Ils seront annulés.`}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void appeler('block_household_from_request')}
                    className="rounded-2xl bg-[#d9573a] px-3.5 py-2 text-sm font-semibold text-white"
                  >
                    Oui, bloquer
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmerBlocage(false)}
                    className="btn-ghost px-3.5 py-2 text-sm"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmerBlocage(true)}
                className="rounded-2xl border-[1.5px] border-[var(--peche)] px-3.5 py-2 text-sm font-semibold text-[#b4452b]"
              >
                Bloquer cette famille
              </button>
            )}
          </div>
        </>
      )}
      {erreur && <p className="mt-2 text-red-700">{erreur}</p>}
    </div>
  )
}

function Ligne({
  titre,
  children,
}: {
  titre: string
  children: React.ReactNode
}) {
  return (
    <div className="rounded-xl bg-[var(--peche-douce)] px-3 py-2">
      <dt className="text-xs text-gray-600">{titre}</dt>
      <dd className="font-semibold text-[var(--forest)]">{children}</dd>
    </div>
  )
}

function FormulaireProposition({
  requestId,
  childId,
  demandeur,
  base,
  trajet,
  onFait,
  onAnnuler,
}: {
  requestId: string
  childId: string
  demandeur: boolean
  base: Proposition | null
  trajet: TrajetInfo | null
  onFait: () => void
  onAnnuler: () => void
}) {
  const [pickupLabel, setPickupLabel] = useState(
    base && !estDomicile(base.pickup_label)
      ? base.pickup_label
      : lieuSansDomicile(trajet?.origin_label ?? null, null, null),
  )
  const [pickupAt, setPickupAt] = useState(
    base
      ? versChampLocal(base.pickup_at)
      : trajet?.scheduled_at
        ? versChampLocal(trajet.scheduled_at)
        : '',
  )
  const [dropoff, setDropoff] = useState(
    base && !estDomicile(base.dropoff_label)
      ? base.dropoff_label
      : lieuSansDomicile(trajet?.destination_label ?? null, null, null),
  )
  const [receveur, setReceveur] = useState(base?.receiver_name ?? '')
  const [mode, setMode] = useState<ModeDepot>(base ? modeDepot(base) : 'adulte')
  const [siege, setSiege] = useState(base?.booster ?? 'non_requis')
  const [urgence, setUrgence] = useState(base?.emergency ?? '')
  const [note, setNote] = useState(base?.note ?? '')
  const [avecRelais, setAvecRelais] = useState(Boolean(base?.relay_label))
  const [relaisLieu, setRelaisLieu] = useState(base?.relay_label ?? '')
  const [relaisHeure, setRelaisHeure] = useState(
    base?.relay_at ? versChampLocal(base.relay_at) : '',
  )
  const [relaisAdulte, setRelaisAdulte] = useState(base?.relay_adult ?? '')
  // Planche 05 : les adultes que la famille a autorisés à recevoir
  // l'enfant. Lisibles seulement par sa famille, donc proposés au seul
  // demandeur.
  const [autorises, setAutorises] = useState<Array<string>>([])
  useEffect(() => {
    if (!demandeur) return
    void supabase
      .from('child_authorized_adults')
      .select('name')
      .eq('child_id', childId)
      .eq('can_receive', true)
      .is('revoked_at', null)
      .then(({ data }) => setAutorises((data ?? []).map((a) => a.name)))
  }, [childId, demandeur])
  const [besoinRehausseur, setBesoinRehausseur] = useState(false)
  useEffect(() => {
    void supabase
      .rpc('trip_request_child_booster', { p_request: requestId })
      .then(({ data }) => {
        if (data !== true) return
        setBesoinRehausseur(true)
        // Prérempli seulement pour une première version : jamais
        // d'écrasement de ce qu'une famille a déjà proposé.
        if (!base) setSiege('fourni_par_famille')
      })
  }, [requestId, base])
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    setErreur(null)
    if (
      [pickupLabel, dropoff, avecRelais ? relaisLieu : ''].some(estDomicile)
    ) {
      setErreur(
        'Indiquez un point de rendez-vous précis : « Domicile » n’est jamais montré à l’autre famille.',
      )
      return
    }
    setEnvoi(true)
    const { error } = await supabase.rpc('propose_trip_request_terms', {
      p_request: requestId,
      p_pickup_label: pickupLabel,
      p_pickup_at: depuisChampLocal(pickupAt),
      p_dropoff_label: dropoff,
      p_receiver_name: mode === 'seul' ? '' : receveur,
      p_dropoff_mode: mode,
      p_booster: siege,
      p_emergency: urgence,
      p_note: note,
      p_relay_label: avecRelais ? relaisLieu : undefined,
      p_relay_at:
        avecRelais && relaisHeure ? depuisChampLocal(relaisHeure) : undefined,
      p_relay_adult: avecRelais ? relaisAdulte : undefined,
    })
    setEnvoi(false)
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    onFait()
  }

  const champ = 'mt-1 w-full field-lagoon px-3 py-2 text-sm'
  return (
    <form
      onSubmit={(e) => void envoyer(e)}
      className="mt-4 space-y-3 rounded-2xl border-[1.5px] border-[var(--bordure)] bg-white/60 p-4"
    >
      <p className="text-xs text-gray-500">
        Reportez ce qui a été convenu. Un point de rendez-vous précis : « près
        du club » ne suffit pas. Proposer vaut votre accord sur cette version ;
        l’autre famille doit encore approuver.
      </p>
      <label className="block text-sm font-medium text-gray-700">
        Point de prise en charge
        <input
          required
          minLength={3}
          value={pickupLabel}
          onChange={(e) => setPickupLabel(e.target.value)}
          className={champ}
        />
      </label>
      <label className="block text-sm font-medium text-gray-700">
        Jour et heure de prise en charge
        <input
          required
          type="datetime-local"
          value={pickupAt}
          onChange={(e) => setPickupAt(e.target.value)}
          className={champ}
        />
      </label>
      <label className="block text-sm font-medium text-gray-700">
        Point d’arrivée
        <input
          required
          minLength={3}
          value={dropoff}
          onChange={(e) => setDropoff(e.target.value)}
          className={champ}
        />
      </label>
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium text-gray-700">
          À l’arrivée, l’enfant est…
        </legend>
        {(
          [
            ['adulte', 'Remis à un adulte'],
            ['lieu', 'Déposé à un lieu (club, école…)'],
            ['seul', 'Il rentre seul, il a la clé'],
          ] as const
        ).map(([valeur, libelle]) => (
          <label
            key={valeur}
            className="flex items-center gap-2 text-sm text-gray-700"
          >
            <input
              type="radio"
              name="mode-depot"
              checked={mode === valeur}
              onChange={() => setMode(valeur)}
            />
            {libelle}
          </label>
        ))}
      </fieldset>
      {mode !== 'seul' && (
        <label className="block text-sm font-medium text-gray-700">
          {mode === 'adulte'
            ? 'Adulte qui reçoit l’enfant à l’arrivée'
            : 'Qui l’accueille sur place (facultatif)'}
          <input
            required={mode === 'adulte'}
            minLength={mode === 'adulte' ? 2 : undefined}
            list={autorises.length > 0 ? 'adultes-autorises' : undefined}
            placeholder="Écrivez son prénom et son nom"
            value={receveur}
            onChange={(e) => setReceveur(e.target.value)}
            className={champ}
          />
          <span className="mt-1 block text-xs font-normal text-gray-500">
            {autorises.length > 0
              ? 'Écrivez librement, ou choisissez un adulte que vous avez autorisé.'
              : 'Écrivez librement le nom de l’adulte.'}
          </span>
          <datalist id="adultes-autorises">
            {autorises.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </label>
      )}
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input
          type="checkbox"
          checked={avecRelais}
          onChange={(e) => setAvecRelais(e.target.checked)}
        />
        Un autre adulte reprend l’enfant en chemin (relais)
      </label>
      {avecRelais && (
        <div className="space-y-3 rounded-xl bg-[var(--menthe)] p-3">
          <p className="text-xs text-gray-500">
            Un seul relais. Il doit nommer l’adulte qui reprend l’enfant : aucun
            segment sans adulte responsable.
          </p>
          <label className="block text-sm font-medium text-gray-700">
            Lieu du relais
            <input
              required
              minLength={3}
              value={relaisLieu}
              onChange={(e) => setRelaisLieu(e.target.value)}
              className={champ}
            />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Heure du relais
            <input
              required
              type="datetime-local"
              value={relaisHeure}
              onChange={(e) => setRelaisHeure(e.target.value)}
              className={champ}
            />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Adulte qui reprend l’enfant
            <input
              required
              minLength={2}
              list={autorises.length > 0 ? 'adultes-autorises' : undefined}
              placeholder="Écrivez son prénom et son nom"
              value={relaisAdulte}
              onChange={(e) => setRelaisAdulte(e.target.value)}
              className={champ}
            />
          </label>
        </div>
      )}
      <label className="block text-sm font-medium text-gray-700">
        Siège
        {besoinRehausseur && (
          <span className="block text-xs font-semibold text-[var(--forest)]">
            L’enfant a besoin d’un rehausseur.
          </span>
        )}
        <select
          value={siege}
          onChange={(e) => setSiege(e.target.value)}
          className={champ}
        >
          {Object.entries(LIBELLE_SIEGE).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium text-gray-700">
        En cas d’urgence ou de retard
        <input
          required
          minLength={3}
          placeholder="Ex. : appeler Claire, puis Marc"
          value={urgence}
          onChange={(e) => setUrgence(e.target.value)}
          className={champ}
        />
        {/* Dossier RGPD du 15/12 : un adulte et un moyen de le joindre,
            jamais d'information médicale (art. 9). */}
        <span className="mt-1 block text-xs font-normal text-gray-500">
          Un adulte à joindre et comment. Aucune information médicale.
        </span>
      </label>
      <label className="block text-sm font-medium text-gray-700">
        Note (facultatif)
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className={champ}
        />
      </label>
      {erreur && (
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
          {erreur}
        </p>
      )}
      <div className="flex gap-3">
        <button
          type="button"
          onClick={onAnnuler}
          className="w-full btn-ghost px-4 py-2 text-sm"
        >
          Annuler
        </button>
        <button
          type="submit"
          disabled={envoi || !pickupAt}
          className="flex w-full items-center justify-center gap-2 btn-lagoon px-4 py-2.5 text-sm font-semibold"
        >
          <Send aria-hidden className="h-4 w-4" />
          {envoi ? 'Envoi…' : 'Proposer'}
        </button>
      </div>
    </form>
  )
}

function Discussion({
  requestId,
  userId,
  messages,
  noms,
  onEnvoye,
}: {
  requestId: string
  userId: string | null
  messages: Array<Message>
  noms: Map<string, string>
  onEnvoye: () => void
}) {
  const [texte, setTexte] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    if (!userId || texte.trim() === '') return
    setErreur(null)
    setEnvoi(true)
    // channel et hub sont fixés par la base (trigger 0034) ; seuls les
    // deux foyers liront ce message.
    const { error } = await supabase.from('messages').insert({
      channel: 'hub',
      author_id: userId,
      body: texte.trim(),
      trip_request_id: requestId,
    })
    setEnvoi(false)
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setTexte('')
    onEnvoye()
  }

  return (
    <div className="space-y-3">
      <h2 className="display-title text-2xl">Discussion</h2>
      <p className="mt-1 text-xs text-gray-500">
        Visible par vos deux familles seulement. Vous pouvez aussi vous appeler
        : Mooveee ne lit pas les échanges extérieurs, reportez ce qui est
        convenu dans la proposition. Pas d’information de santé ici.
      </p>
      <ul className="mt-3 space-y-2">
        {messages.length === 0 && (
          <li className="text-sm text-gray-500">Aucun message.</li>
        )}
        {messages.map((m) => {
          const moi = m.author_id === userId
          return (
            <li
              key={m.id}
              className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                moi
                  ? 'ml-auto bg-[var(--turquoise)] text-white'
                  : 'border border-[var(--bordure)] bg-white text-[var(--forest)]'
              }`}
            >
              <p
                className={`text-[11px] font-medium ${moi ? 'text-white/85' : 'text-gray-500'}`}
              >
                {moi ? 'Vous' : (noms.get(m.author_id) ?? 'L’autre famille')} ·{' '}
                {new Date(m.created_at).toLocaleTimeString('fr-BE', {
                  timeZone: 'Europe/Brussels',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
              <p className="whitespace-pre-wrap">{m.body}</p>
            </li>
          )
        })}
      </ul>
      <form onSubmit={(e) => void envoyer(e)} className="mt-3 flex gap-2">
        <label htmlFor="message-texte" className="sr-only">
          Votre message
        </label>
        <input
          id="message-texte"
          value={texte}
          maxLength={2000}
          onChange={(e) => setTexte(e.target.value)}
          placeholder="Votre message"
          className="w-full field-lagoon px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={envoi || texte.trim() === ''}
          className="btn-lagoon shrink-0 px-3.5 py-2 text-sm font-semibold"
        >
          <Send aria-hidden className="mr-1.5 inline h-4 w-4" />
          Envoyer
        </button>
      </form>
      {erreur && (
        <p className="mt-2 rounded-md bg-red-50 p-3 text-sm text-red-800">
          {erreur}
        </p>
      )}
    </div>
  )
}
