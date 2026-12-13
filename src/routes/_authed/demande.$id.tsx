import { useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { fromBrusselsWallClock, toBrusselsWallClock } from '@/lib/trips'

import type { FormEvent } from 'react'
import type { Database } from '@/types/database'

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
  booster: string
  emergency: string
  note: string | null
  created_at: string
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
        'id, trip_id, status, message, expires_at, requester_id, requester_household_id',
      )
      .eq('id', id)
      .maybeSingle()
    if (e || !r) {
      setErreur(e?.message ?? 'Demande introuvable.')
      setLoading(false)
      return
    }
    const demandeur = r.requester_household_id === membre?.household_id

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
          'direction, scheduled_at, origin_label, destination_label, hub_id',
        )
        .eq('id', r.trip_id)
        .maybeSingle()
      info = data
    }

    const [propsRes, msgsRes] = await Promise.all([
      supabase
        .from('trip_request_proposals')
        .select(
          'id, version, author_id, pickup_label, pickup_at, dropoff_label, receiver_name, booster, emergency, note, created_at',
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
    if (error) setErreurAction(error.message)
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
  const derniere = propositions.at(0) ?? null
  const accordsDerniere = derniere
    ? accords.filter((a) => a.proposal_id === derniere.id)
    : []
  const jaiApprouve = accordsDerniere.some((a) => a.household_id === monFoyer)
  const autreApprouve = accordsDerniere.some((a) => a.household_id !== monFoyer)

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
      <div className="mx-auto w-full max-w-lg space-y-6">
        <div className="island-shell rounded-3xl p-6">
          <Link to="/demandes" className="text-sm text-gray-600 underline">
            ← Demandes
          </Link>
          <h1 className="display-title mt-2 text-2xl font-semibold">
            {demandeur ? 'Ma demande de place' : 'Demande reçue'}
          </h1>
          {trajet?.scheduled_at && (
            <p className="mt-1 text-sm text-gray-700">
              {trajet.direction === 'aller' ? 'Aller' : 'Retour'} du{' '}
              {dateLongue(trajet.scheduled_at)}
              <br />
              {trajet.origin_label} → {trajet.destination_label}
            </p>
          )}

          <ol className="mt-4 flex gap-1" aria-label="Avancement">
            {ETAPES.map((e, i) => (
              <li
                key={e.cle}
                className="flex-1 text-center text-[11px] font-medium"
                aria-current={i === etapeCourante ? 'step' : undefined}
              >
                <span
                  className="mb-1 block h-1 rounded-full"
                  style={{
                    background:
                      i <= etapeCourante && ouverte !== false
                        ? 'var(--lagoon-deep)'
                        : req.status === 'accepte'
                          ? 'var(--lagoon-deep)'
                          : '#e5e7eb',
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
          />

          {req.message && (
            <p className="mt-3 rounded-md bg-gray-50 p-3 text-sm text-gray-700">
              Message de la demande : « {req.message} »
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            {!demandeur && req.status === 'en_attente' && (
              <button
                type="button"
                disabled={action}
                onClick={() => void appeler('open_trip_request_discussion')}
                className="btn-lagoon px-3.5 py-1.5 text-sm font-semibold"
              >
                Ouvrir la discussion
              </button>
            )}
            {!demandeur && ouverte && (
              <button
                type="button"
                disabled={action}
                onClick={() => void appeler('refuse_trip_request')}
                className="rounded-md border border-red-200 px-3 py-1.5 text-sm font-medium text-red-600"
              >
                Refuser
              </button>
            )}
            {demandeur && ouverte && (
              <button
                type="button"
                disabled={action}
                onClick={() => void appeler('withdraw_trip_request')}
                className="btn-ghost px-3.5 py-1.5 text-sm"
              >
                Retirer ma demande
              </button>
            )}
          </div>
          {erreurAction && (
            <p className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-800">
              {erreurAction}
            </p>
          )}
        </div>

        {req.status === 'accepte' && (
          <Link
            to="/trajet/$id"
            params={{ id: req.trip_id }}
            className="block island-shell rounded-3xl p-5 text-center text-sm font-semibold text-teal-800 underline"
          >
            Ouvrir la fiche du trajet (jour J)
          </Link>
        )}

        {(req.status === 'en_discussion' || req.status === 'accepte') && (
          <PanneauProposition
            requestId={req.id}
            statut={req.status}
            trajet={trajet}
            derniere={derniere}
            anciennes={propositions.slice(1)}
            jaiApprouve={jaiApprouve}
            autreApprouve={autreApprouve}
            onChange={() => void charger()}
          />
        )}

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
}: {
  statut: RequestStatus
  echeance: string | null
  demandeur: boolean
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
  return (
    <div className="mt-4 rounded-md bg-blue-50 p-3 text-sm text-blue-900">
      <p>{texte[statut]}</p>
      {(statut === 'en_attente' || statut === 'en_discussion') && echeance && (
        <p className="mt-1 font-medium">Échéance : {dateLongue(echeance)}</p>
      )}
    </div>
  )
}

function PanneauProposition({
  requestId,
  statut,
  trajet,
  derniere,
  anciennes,
  jaiApprouve,
  autreApprouve,
  onChange,
}: {
  requestId: string
  statut: RequestStatus
  trajet: TrajetInfo | null
  derniere: Proposition | null
  anciennes: Array<Proposition>
  jaiApprouve: boolean
  autreApprouve: boolean
  onChange: () => void
}) {
  const [formOuvert, setFormOuvert] = useState(false)
  const [action, setAction] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  async function approuver() {
    if (!derniere) return
    setErreur(null)
    setAction(true)
    const { data, error } = await supabase.rpc(
      'approve_trip_request_proposal',
      { p_proposal: derniere.id },
    )
    setAction(false)
    if (error) setErreur(error.message)
    else if (data === 'reserve') setMessage('Réservé : la place est retenue.')
    onChange()
  }

  async function retirerAccord() {
    if (!derniere) return
    setErreur(null)
    setAction(true)
    const { error } = await supabase.rpc('withdraw_trip_request_approval', {
      p_proposal: derniere.id,
    })
    setAction(false)
    if (error) setErreur(error.message)
    onChange()
  }

  return (
    <div className="island-shell rounded-3xl p-6">
      <h2 className="text-base font-semibold">
        {statut === 'accepte' ? 'Récapitulatif réservé' : 'Proposition'}
      </h2>

      {!derniere ? (
        <p className="mt-2 text-sm text-gray-600">
          Aucune proposition pour l’instant. Une fois d’accord dans la
          discussion, l’une des deux familles reporte les conditions ici : c’est
          ce récapitulatif, et lui seul, que les deux approuvent.
        </p>
      ) : (
        <>
          <p className="mt-1 text-xs text-gray-500">
            Version {derniere.version} · {dateLongue(derniere.created_at)}
          </p>
          <dl className="mt-3 space-y-1.5 text-sm">
            <Ligne titre="Prise en charge">
              {derniere.pickup_label}, {dateLongue(derniere.pickup_at)}
            </Ligne>
            <Ligne titre="Arrivée">{derniere.dropoff_label}</Ligne>
            <Ligne titre="Adulte qui reçoit l’enfant">
              {derniere.receiver_name}
            </Ligne>
            <Ligne titre="Siège">
              {LIBELLE_SIEGE[derniere.booster] ?? derniere.booster}
            </Ligne>
            <Ligne titre="En cas d’urgence">{derniere.emergency}</Ligne>
            {derniere.note && <Ligne titre="Note">{derniere.note}</Ligne>}
          </dl>

          {statut === 'en_discussion' && (
            <div className="mt-4 rounded-md bg-gray-50 p-3 text-sm">
              <p>
                Votre accord :{' '}
                <strong>{jaiApprouve ? 'donné' : 'attendu'}</strong> · Autre
                famille : <strong>{autreApprouve ? 'donné' : 'attendu'}</strong>
              </p>
              <p className="mt-1 text-xs text-gray-500">
                La place est réservée dès que les deux accords portent sur cette
                version. Une nouvelle version annule les accords.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {!jaiApprouve ? (
                  <button
                    type="button"
                    disabled={action}
                    onClick={() => void approuver()}
                    className="btn-lagoon px-3.5 py-1.5 text-sm font-semibold"
                  >
                    {autreApprouve
                      ? 'Approuver et réserver'
                      : 'Approuver cette version'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={action}
                    onClick={() => void retirerAccord()}
                    className="btn-ghost px-3.5 py-1.5 text-sm"
                  >
                    Retirer mon accord
                  </button>
                )}
              </div>
            </div>
          )}
        </>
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

      {statut === 'en_discussion' &&
        (formOuvert ? (
          <FormulaireProposition
            requestId={requestId}
            base={derniere}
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
            className="mt-4 text-sm font-medium text-teal-800 underline"
          >
            {derniere ? 'Proposer une modification' : 'Faire une proposition'}
          </button>
        ))}

      {anciennes.length > 0 && (
        <details className="mt-4 text-sm text-gray-600">
          <summary>Versions précédentes ({anciennes.length})</summary>
          <ul className="mt-2 space-y-1">
            {anciennes.map((p) => (
              <li key={p.id}>
                Version {p.version} : {p.pickup_label},{' '}
                {dateLongue(p.pickup_at)} → {p.dropoff_label}
              </li>
            ))}
          </ul>
        </details>
      )}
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
    <div>
      <dt className="text-xs text-gray-500">{titre}</dt>
      <dd className="text-gray-900">{children}</dd>
    </div>
  )
}

function FormulaireProposition({
  requestId,
  base,
  trajet,
  onFait,
  onAnnuler,
}: {
  requestId: string
  base: Proposition | null
  trajet: TrajetInfo | null
  onFait: () => void
  onAnnuler: () => void
}) {
  const [pickupLabel, setPickupLabel] = useState(
    base?.pickup_label ?? trajet?.origin_label ?? '',
  )
  const [pickupAt, setPickupAt] = useState(
    base
      ? versChampLocal(base.pickup_at)
      : trajet?.scheduled_at
        ? versChampLocal(trajet.scheduled_at)
        : '',
  )
  const [dropoff, setDropoff] = useState(
    base?.dropoff_label ?? trajet?.destination_label ?? '',
  )
  const [receveur, setReceveur] = useState(base?.receiver_name ?? '')
  const [siege, setSiege] = useState(base?.booster ?? 'non_requis')
  const [urgence, setUrgence] = useState(base?.emergency ?? '')
  const [note, setNote] = useState(base?.note ?? '')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    setErreur(null)
    setEnvoi(true)
    const { error } = await supabase.rpc('propose_trip_request_terms', {
      p_request: requestId,
      p_pickup_label: pickupLabel,
      p_pickup_at: depuisChampLocal(pickupAt),
      p_dropoff_label: dropoff,
      p_receiver_name: receveur,
      p_booster: siege,
      p_emergency: urgence,
      p_note: note,
    })
    setEnvoi(false)
    if (error) {
      setErreur(error.message)
      return
    }
    onFait()
  }

  const champ = 'mt-1 w-full field-lagoon px-3 py-2 text-sm'
  return (
    <form
      onSubmit={(e) => void envoyer(e)}
      className="mt-4 space-y-3 rounded-md border border-gray-200 p-4"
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
      <label className="block text-sm font-medium text-gray-700">
        Adulte qui reçoit l’enfant à l’arrivée
        <input
          required
          minLength={2}
          value={receveur}
          onChange={(e) => setReceveur(e.target.value)}
          className={champ}
        />
      </label>
      <label className="block text-sm font-medium text-gray-700">
        Siège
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
          className="w-full btn-lagoon px-4 py-2.5 text-sm font-semibold"
        >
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
      setErreur(error.message)
      return
    }
    setTexte('')
    onEnvoye()
  }

  return (
    <div className="island-shell rounded-3xl p-6">
      <h2 className="text-base font-semibold">Discussion</h2>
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
              className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                moi ? 'ml-auto bg-teal-50 text-teal-900' : 'bg-gray-100'
              }`}
            >
              <p className="text-[11px] font-medium text-gray-500">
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
