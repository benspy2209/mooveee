import { useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/lib/auth'
import { messageErreur } from '@/lib/erreurs'
import { periodeDe } from '@/lib/vacances'
import { chargerVacances } from '@/components/Vacances'
import { TitreEcran } from '@/components/ui-mooveee'
import { majuscule } from '@/lib/rendezvous'

// Chemin 1 du « Parcours simplifié » (Stéphane, 29/12) : « J'ai besoin
// d'un trajet » ouvre les trajets sans conducteur, puis trois touches :
// « Trouver quelqu'un », « Demander », « Accepter ».
// Demander = prévenir le foyer (0060, s'il y a un autre adulte) et les
// cercles (0070). Les familles des cercles ne voient ni le prénom de
// l'enfant, ni l'adresse, ni un contact (interdit 9). Rien n'est confirmé
// sans le parent (interdit 4). Après une erreur, on relit la base.

export const Route = createFileRoute('/_authed/trouver')({
  component: TrouverPage,
  validateSearch: (search: Record<string, unknown>): { trajet?: string } => ({
    trajet: typeof search.trajet === 'string' ? search.trajet : undefined,
  }),
})

interface Trajet {
  id: string
  activity_id: string | null
  direction: 'aller' | 'retour'
  scheduled_at: string
  status: string
  driver_id: string | null
  covered_by_trip_id: string | null
  origin_label: string | null
  destination_label: string | null
  activities: { label: string } | null
  meeting_points: { label: string } | null
  trip_children: Array<{ children: { first_name: string } | null }>
}

interface Reponse {
  offer_id: string
  driver_first_name: string | null
  hub_name: string | null
  status: string
}

type Besoin = 'recherche' | 'trouve' | 'confirme' | 'annule'

const TZ = 'Europe/Brussels'

function jourCle(iso: string) {
  return new Date(iso).toLocaleDateString('sv-SE', { timeZone: TZ })
}

function quand(iso: string) {
  const j = new Date(iso).toLocaleDateString('fr-BE', {
    timeZone: TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const h = new Date(iso).toLocaleTimeString('fr-BE', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
  })
  return `${majuscule(j)} · ${h}`
}

function titre(t: Trajet) {
  const enfants = t.trip_children
    .map((c) => c.children?.first_name)
    .filter(Boolean)
    .join(', ')
  const activite = majuscule(t.activities?.label ?? 'Trajet')
  return enfants ? `${enfants} · ${activite}` : activite
}

function TrouverPage() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const { trajet: trajetDemande } = Route.useSearch()
  const [chargement, setChargement] = useState(true)
  const [erreur, setErreur] = useState<string | null>(null)
  const [trajets, setTrajets] = useState<Array<Trajet>>([])
  const [besoins, setBesoins] = useState<Map<string, Besoin>>(new Map())
  const [autresAdultes, setAutresAdultes] = useState(false)
  const [choisi, setChoisi] = useState<string | null>(trajetDemande ?? null)

  const charger = useCallback(async () => {
    if (!userId) return
    const { data: foyer } = await supabase
      .from('household_members')
      .select('household_id')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle()
    if (!foyer) {
      setChargement(false)
      return
    }
    const vacances = await chargerVacances(foyer.household_id)
    const [{ data, error }, { count }] = await Promise.all([
      supabase
        .from('trips')
        .select(
          'id, activity_id, direction, scheduled_at, status, driver_id, covered_by_trip_id, origin_label, destination_label, activities(label), meeting_points(label), trip_children(children(first_name))',
        )
        .eq('household_id', foyer.household_id)
        .not('activity_id', 'is', null)
        .neq('status', 'annule')
        .gte('scheduled_at', new Date().toISOString())
        .lte(
          'scheduled_at',
          new Date(Date.now() + 42 * 86_400_000).toISOString(),
        )
        .order('scheduled_at')
        .limit(200),
      supabase
        .from('household_members')
        .select('user_id', { count: 'exact', head: true })
        .eq('household_id', foyer.household_id),
    ])
    if (error) {
      setErreur(messageErreur(error))
      setChargement(false)
      return
    }
    const liste = (data as unknown as Array<Trajet>).filter(
      (t) =>
        t.trip_children.length > 0 &&
        periodeDe(t.scheduled_at, vacances) === null,
    )
    setTrajets(liste)
    setAutresAdultes((count ?? 0) > 1)
    const ids = liste.map((t) => t.id)
    if (ids.length > 0) {
      const { data: b } = await supabase
        .from('trip_needs')
        .select('trip_id, status')
        .in('trip_id', ids)
      setBesoins(new Map((b ?? []).map((x) => [x.trip_id, x.status as Besoin])))
    }
    setChargement(false)
  }, [userId])

  useEffect(() => {
    void charger()
  }, [charger])

  const sansConducteur = trajets.filter(
    (t) => !t.driver_id && !t.covered_by_trip_id,
  )
  const trajet = choisi ? trajets.find((t) => t.id === choisi) : undefined

  return (
    <main className="min-h-screen px-4 py-8">
      <div className="mx-auto w-full max-w-lg space-y-5">
        {erreur && (
          <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
            {erreur}
          </p>
        )}
        {chargement ? (
          <p className="text-sm text-gray-500">Chargement…</p>
        ) : trajet ? (
          <Demande
            trajet={trajet}
            retour={retourDuJour(trajet, trajets)}
            besoin={besoins.get(trajet.id)}
            autresAdultes={autresAdultes}
            onRetour={() => setChoisi(null)}
            onChange={() => void charger()}
          />
        ) : (
          <>
            <TitreEcran
              titre="J’ai besoin d’un trajet"
              sousTitre="Vos prochains trajets sans conducteur. Choisissez-en un, Mooveee prévient votre foyer et vos cercles."
            />
            {sansConducteur.length === 0 ? (
              <div className="rounded-3xl bg-white/70 p-5 text-sm text-gray-700">
                Tous vos trajets des six prochaines semaines ont quelqu’un.{' '}
                <Link to="/activites" className="underline">
                  Ajouter une activité
                </Link>
              </div>
            ) : (
              <ul className="space-y-3">
                {sansConducteur.map((t) => {
                  const b = besoins.get(t.id)
                  return (
                    <li
                      key={t.id}
                      className="rounded-3xl border-l-[6px] border-[#d9534f] bg-white p-4"
                      style={
                        b === 'recherche' || b === 'trouve'
                          ? { borderLeftColor: '#e8a33d' }
                          : undefined
                      }
                    >
                      <p className="text-xs font-bold uppercase tracking-wide text-gray-500">
                        {b === 'trouve'
                          ? 'Quelqu’un peut conduire : à accepter'
                          : b === 'recherche'
                            ? 'Recherche en cours'
                            : 'À organiser'}
                      </p>
                      <p className="mt-1 font-bold text-gray-900">
                        {titre(t)}, {t.direction}
                      </p>
                      <p className="text-sm text-gray-600">
                        {quand(t.scheduled_at)}
                      </p>
                      <button
                        type="button"
                        onClick={() => setChoisi(t.id)}
                        className="mt-3 w-full btn-lagoon px-4 py-3 text-base font-semibold"
                      >
                        {b === 'trouve'
                          ? 'Voir les réponses'
                          : b === 'recherche'
                            ? 'Voir la demande'
                            : 'Trouver quelqu’un'}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </main>
  )
}

// Le trajet retour du même jour et de la même activité, encore sans
// conducteur : proposé avec « Retour aussi ».
function retourDuJour(t: Trajet, tous: Array<Trajet>): Trajet | undefined {
  if (t.direction !== 'aller') return undefined
  return tous.find(
    (x) =>
      x.direction === 'retour' &&
      x.activity_id === t.activity_id &&
      jourCle(x.scheduled_at) === jourCle(t.scheduled_at) &&
      !x.driver_id &&
      !x.covered_by_trip_id,
  )
}

function Demande({
  trajet,
  retour,
  besoin,
  autresAdultes,
  onRetour,
  onChange,
}: {
  trajet: Trajet
  retour: Trajet | undefined
  besoin: Besoin | undefined
  autresAdultes: boolean
  onRetour: () => void
  onChange: () => void
}) {
  const [avecRetour, setAvecRetour] = useState(false)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [reponses, setReponses] = useState<Array<Reponse>>([])

  const lireReponses = useCallback(async () => {
    const { data } = await supabase.rpc('need_offers_for_trip', {
      p_trip: trajet.id,
    })
    setReponses(data ?? [])
  }, [trajet.id])

  useEffect(() => {
    if (besoin === 'recherche' || besoin === 'trouve') void lireReponses()
  }, [besoin, lireReponses])

  async function demander() {
    setOccupe(true)
    setErreur(null)
    const ids = [trajet.id, ...(avecRetour && retour ? [retour.id] : [])]
    for (const id of ids) {
      if (autresAdultes) {
        // Le foyer d'abord : une erreur ici (déjà demandé) ne bloque pas.
        await supabase.rpc('ask_household', { p_trip: id })
      }
      const { error } = await supabase.rpc('publish_need', { p_trip: id })
      if (error) {
        setErreur(messageErreur(error))
        break
      }
    }
    setOccupe(false)
    onChange()
  }

  async function accepter(offerId: string) {
    setOccupe(true)
    setErreur(null)
    const { error } = await supabase.rpc('accept_need_offer', {
      p_offer: offerId,
    })
    setOccupe(false)
    if (error) setErreur(messageErreur(error))
    onChange()
  }

  async function arreter() {
    setOccupe(true)
    setErreur(null)
    const { error } = await supabase.rpc('cancel_need', { p_trip: trajet.id })
    setOccupe(false)
    if (error) setErreur(messageErreur(error))
    onChange()
  }

  // Jamais le domicile : sans point choisi, c'est le point du cercle
  // (accept_need_offer le prend par défaut).
  const rdv =
    trajet.meeting_points?.label ?? 'le point de rendez-vous du cercle'

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onRetour}
        className="text-sm font-semibold text-[var(--forest)] underline"
      >
        ← Mes trajets sans conducteur
      </button>
      <TitreEcran titre="Trouver quelqu’un" />
      <div className="rounded-3xl bg-white p-5">
        <p className="text-lg font-bold text-gray-900">{titre(trajet)}</p>
        <p className="text-sm text-gray-700">{quand(trajet.scheduled_at)}</p>
        <p className="text-sm text-gray-700">Rendez-vous : {rdv}</p>
      </div>

      {erreur && (
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
          {erreur}
        </p>
      )}

      {besoin === 'confirme' || trajet.covered_by_trip_id ? (
        <div className="rounded-3xl bg-[var(--menthe)] p-5">
          <p className="font-bold text-[var(--forest)]">Trajet confirmé</p>
          <Link
            to="/trajet/$id"
            params={{ id: trajet.covered_by_trip_id ?? trajet.id }}
            className="mt-3 block btn-lagoon px-4 py-3 text-center font-semibold no-underline"
          >
            Ouvrir la fiche du trajet
          </Link>
        </div>
      ) : besoin === 'recherche' || besoin === 'trouve' ? (
        <div className="space-y-3">
          {reponses.filter((r) => r.status === 'propose').length === 0 ? (
            <div className="rounded-3xl bg-[#fdf3e1] p-5 text-sm text-gray-800">
              <p className="font-bold">Recherche en cours</p>
              <p className="mt-1">
                {autresAdultes
                  ? 'Votre foyer et vos cercles sont prévenus.'
                  : 'Vos cercles sont prévenus.'}{' '}
                Vous recevrez une notification dès qu’une famille peut conduire.
              </p>
            </div>
          ) : (
            <>
              <p className="font-bold text-gray-900">
                {reponses.filter((r) => r.status === 'propose').length} réponse
                {reponses.filter((r) => r.status === 'propose').length > 1
                  ? 's'
                  : ''}
              </p>
              {reponses
                .filter((r) => r.status === 'propose')
                .map((r) => (
                  <div key={r.offer_id} className="rounded-3xl bg-white p-4">
                    <p className="font-bold text-gray-900">
                      {r.driver_first_name ?? 'Une famille'}
                    </p>
                    {r.hub_name && (
                      <p className="text-sm text-gray-600">
                        Cercle {r.hub_name}
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={occupe}
                      onClick={() => void accepter(r.offer_id)}
                      className="mt-3 w-full btn-lagoon px-4 py-3 font-semibold"
                    >
                      Accepter {r.driver_first_name ?? ''}
                    </button>
                  </div>
                ))}
              <p className="text-xs text-gray-600">
                Rien n’est confirmé sans vous. Mooveee ne garantit pas les
                personnes : échangez avant d’accepter.
              </p>
            </>
          )}
          <button
            type="button"
            disabled={occupe}
            onClick={() => void arreter()}
            className="text-sm text-gray-700 underline"
          >
            Arrêter la recherche
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex gap-2">
            <span className="rounded-full bg-[var(--forest)] px-4 py-2 text-sm font-semibold text-white">
              {trajet.direction === 'aller' ? 'Aller' : 'Retour'}
            </span>
            {retour && (
              <button
                type="button"
                aria-pressed={avecRetour}
                onClick={() => setAvecRetour((v) => !v)}
                className={`rounded-full px-4 py-2 text-sm font-semibold ${
                  avecRetour
                    ? 'bg-[var(--forest)] text-white'
                    : 'bg-white text-[var(--forest)] ring-1 ring-[var(--bordure)]'
                }`}
              >
                Retour aussi
              </button>
            )}
          </div>
          <p className="text-sm text-gray-700">
            On prévient {autresAdultes ? 'votre foyer et ' : ''}vos cercles. Le
            prénom de votre enfant reste caché jusqu’à votre accord, votre
            adresse et votre téléphone ne sont jamais montrés.
          </p>
          <button
            type="button"
            disabled={occupe}
            onClick={() => void demander()}
            className="w-full btn-lagoon px-4 py-3.5 text-base font-semibold"
          >
            Demander
          </button>
        </div>
      )}
    </div>
  )
}
