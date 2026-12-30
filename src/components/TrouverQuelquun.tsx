// « Trouver quelqu'un » (maquette de navigation du 28/12 ; document « De la
// demande à l'arrivée » du 29/12, bloc 1 ; migration 0070).
// Un seul bouton sur un trajet à organiser. Mooveee prévient d'abord les
// adultes du foyer (0060), puis, SEULEMENT si le parent confirme, les
// familles de ses cercles. La première qui répond « Je peux », le parent
// accepte, et le trajet passe au vert. Rien n'est confirmé sans le parent
// (interdit 4). Les familles du cercle ne voient jamais le prénom de
// l'enfant, l'adresse ni un contact (interdit 9).
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { messageErreur } from '@/lib/erreurs'
import { BRUSSELS_TZ } from '@/lib/trips'
import type { DemandeFoyer } from '@/components/CalendrierCouleurs'

export type StatutBesoin = 'recherche' | 'trouve' | 'confirme' | 'annule'

export function useBesoins(tripIds: Array<string>, cle: number) {
  const [map, setMap] = useState<Map<string, StatutBesoin>>(new Map())
  const ids = tripIds.join(',')
  useEffect(() => {
    let actif = true
    const liste = ids ? ids.split(',') : []
    if (liste.length === 0) {
      setMap(new Map())
      return
    }
    void supabase
      .from('trip_needs')
      .select('trip_id, status')
      .in('trip_id', liste)
      .then(({ data }) => {
        if (actif)
          setMap(
            new Map(
              (data ?? []).map((d) => [d.trip_id, d.status as StatutBesoin]),
            ),
          )
      })
    return () => {
      actif = false
    }
  }, [ids, cle])
  return map
}

interface Reponse {
  offer_id: string
  driver_first_name: string | null
  hub_name: string | null
  status: string
}

function quandCourt(iso: string) {
  return new Date(iso).toLocaleString('fr-BE', {
    timeZone: BRUSSELS_TZ,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function TrouverQuelquun({
  tripId,
  resume,
  besoin,
  demandeFoyer,
  autresAdultes,
  onChange,
}: {
  tripId: string
  /** « Zoé · mercredi 14:00 · Tennis » : enfant, jour et heure déjà remplis. */
  resume: string
  besoin: StatutBesoin | undefined
  demandeFoyer: DemandeFoyer | undefined
  autresAdultes: boolean
  onChange: () => void
}) {
  const [ouvert, setOuvert] = useState(false)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [reponses, setReponses] = useState<Array<Reponse>>([])

  const enCours = besoin === 'recherche' || besoin === 'trouve'

  const chargerReponses = useCallback(async () => {
    const { data } = await supabase.rpc('need_offers_for_trip', {
      p_trip: tripId,
    })
    setReponses((data ?? []).filter((r) => r.status === 'propose'))
  }, [tripId])

  useEffect(() => {
    if (besoin === 'trouve') void chargerReponses()
  }, [besoin, chargerReponses])

  async function appeler(fn: () => PromiseLike<{ error: unknown }>) {
    setOccupe(true)
    setErreur(null)
    const { error } = await fn()
    setOccupe(false)
    if (error) {
      setErreur(messageErreur(error))
      // Pas d'état optimiste : on relit la base.
      onChange()
      return false
    }
    onChange()
    return true
  }

  const demanderFoyer = () =>
    appeler(() => supabase.rpc('ask_household', { p_trip: tripId }))
  const prevenirCercles = async () => {
    if (await appeler(() => supabase.rpc('publish_need', { p_trip: tripId }))) {
      setOuvert(false)
    }
  }
  const arreter = () =>
    appeler(() => supabase.rpc('cancel_need', { p_trip: tripId }))
  const accepter = (offerId: string) =>
    appeler(() => supabase.rpc('accept_need_offer', { p_offer: offerId }))

  const foyerEnCours = demandeFoyer && demandeFoyer.expired_at == null

  return (
    <div className="mt-1.5 space-y-1.5">
      {besoin === 'recherche' && (
        <div className="rounded-xl bg-[#fdf1d6] p-2.5 text-sm text-[#8a5a12]">
          <p className="font-semibold">Recherche en cours</p>
          <p>
            Les familles de vos cercles sont prévenues. Vous serez averti dès
            que quelqu’un peut conduire.
          </p>
          <button
            type="button"
            disabled={occupe}
            onClick={() => void arreter()}
            className="mt-1 font-semibold underline disabled:opacity-60"
          >
            Arrêter la recherche
          </button>
        </div>
      )}

      {besoin === 'trouve' && (
        <div className="rounded-xl bg-[#fdf1d6] p-2.5 text-sm text-[#8a5a12]">
          <p className="font-semibold">Conducteur trouvé : à vous d’accepter</p>
          <ul className="mt-1.5 space-y-1.5">
            {reponses.map((r) => (
              <li
                key={r.offer_id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/70 px-2.5 py-2"
              >
                <span className="text-[var(--forest)]">
                  <strong>{r.driver_first_name ?? 'Un parent'}</strong>
                  {r.hub_name ? ` · cercle ${r.hub_name}` : ''} peut conduire
                </span>
                <button
                  type="button"
                  disabled={occupe}
                  onClick={() => void accepter(r.offer_id)}
                  className="btn-lagoon px-3 py-1 text-sm font-semibold disabled:opacity-60"
                >
                  Accepter
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-xs">
            Rien n’est confirmé sans vous. Mooveee ne garantit pas les personnes
            : échangez avant d’accepter.
          </p>
          <button
            type="button"
            disabled={occupe}
            onClick={() => void arreter()}
            className="mt-1 text-xs font-semibold underline disabled:opacity-60"
          >
            Arrêter la recherche
          </button>
        </div>
      )}

      {!enCours && !ouvert && (
        <button
          type="button"
          onClick={() => setOuvert(true)}
          className="btn-lagoon px-3.5 py-1.5 text-sm font-semibold"
        >
          Trouver quelqu’un
        </button>
      )}

      {!enCours && ouvert && (
        <div className="rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-3 text-sm">
          <p className="font-bold text-[var(--forest)]">{resume}</p>
          <ol className="mt-2 space-y-2.5">
            {autresAdultes && (
              <li>
                <p className="font-semibold text-[var(--forest)]">
                  1. D’abord votre foyer
                </p>
                {foyerEnCours ? (
                  <p className="text-gray-700">
                    Demandé aux adultes du foyer, réponse attendue avant{' '}
                    {quandCourt(demandeFoyer.deadline)}.
                  </p>
                ) : demandeFoyer ? (
                  <p className="text-gray-700">
                    Personne du foyer ne s’est proposé.
                  </p>
                ) : (
                  <button
                    type="button"
                    disabled={occupe}
                    onClick={() => void demanderFoyer()}
                    className="mt-1 btn-ghost px-3 py-1 text-sm font-semibold disabled:opacity-60"
                  >
                    Demander aux adultes du foyer
                  </button>
                )}
              </li>
            )}
            <li>
              <p className="font-semibold text-[var(--forest)]">
                {autresAdultes ? '2. Ensuite vos cercles' : 'Vos cercles'}
              </p>
              <p className="text-gray-700">
                Les familles de vos cercles verront le jour, l’heure, le lieu de
                l’activité et le nombre d’enfants. Jamais le prénom de votre
                enfant, votre adresse ni votre téléphone.
              </p>
              <button
                type="button"
                disabled={occupe}
                onClick={() => void prevenirCercles()}
                className="mt-1.5 btn-lagoon px-3.5 py-1.5 text-sm font-semibold disabled:opacity-60"
              >
                {occupe ? 'Un instant…' : 'Prévenir mes cercles'}
              </button>
            </li>
          </ol>
          <button
            type="button"
            onClick={() => setOuvert(false)}
            className="mt-2 text-xs font-semibold text-gray-600 underline"
          >
            Annuler
          </button>
        </div>
      )}

      {erreur && (
        <p role="alert" className="text-xs text-red-700">
          {erreur}
        </p>
      )}
    </div>
  )
}

// --- Côté cercle : les demandes des familles ---------------------------------

interface DemandeCercle {
  need_id: string
  hub_name: string | null
  parent_first_name: string | null
  direction: 'aller' | 'retour'
  scheduled_at: string
  activity_label: string | null
  place_label: string | null
  meeting_point_label: string | null
  departure_zone: string | null
  children_count: number
  my_offer_status: string | null
}

const CLE_MASQUEES = 'mooveee.besoins-masques'

function masquees(): Set<string> {
  try {
    return new Set(
      JSON.parse(localStorage.getItem(CLE_MASQUEES) ?? '[]') as Array<string>,
    )
  } catch {
    return new Set()
  }
}

export function useNbDemandesCercle(cle = 0) {
  const [nb, setNb] = useState(0)
  useEffect(() => {
    let actif = true
    void supabase.rpc('needs_for_me').then(({ data }) => {
      if (!actif) return
      const caches = masquees()
      setNb(
        (data ?? []).filter(
          (d) => !caches.has(d.need_id) && d.my_offer_status == null,
        ).length,
      )
    })
    return () => {
      actif = false
    }
  }, [cle])
  return nb
}

export function DemandesDesFamilles() {
  const [liste, setListe] = useState<Array<DemandeCercle>>([])
  const [caches, setCaches] = useState<Set<string>>(() => masquees())
  const [occupe, setOccupe] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  const charger = useCallback(async () => {
    const { data, error } = await supabase.rpc('needs_for_me')
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setListe(data)
  }, [])

  useEffect(() => {
    void charger()
  }, [charger])

  async function repondre(needId: string, retirer: boolean) {
    setOccupe(needId)
    setErreur(null)
    const { error } = retirer
      ? await supabase.rpc('withdraw_need_offer', { p_need: needId })
      : await supabase.rpc('offer_for_need', { p_need: needId })
    setOccupe(null)
    if (error) setErreur(messageErreur(error))
    await charger()
  }

  function pasCetteFois(needId: string) {
    const s = new Set(caches)
    s.add(needId)
    setCaches(s)
    try {
      localStorage.setItem(CLE_MASQUEES, JSON.stringify([...s]))
    } catch {
      // stockage indisponible : la demande reste simplement masquée ici
    }
  }

  const visibles = liste.filter((d) => !caches.has(d.need_id))
  if (visibles.length === 0) return null

  return (
    <section aria-labelledby="demandes-familles" className="space-y-2">
      <h2
        id="demandes-familles"
        className="text-lg font-bold text-[var(--forest)]"
      >
        Des familles cherchent quelqu’un
      </h2>
      <ul className="space-y-2">
        {visibles.map((d) => {
          const j = new Date(d.scheduled_at).toLocaleString('fr-BE', {
            timeZone: BRUSSELS_TZ,
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            hour: '2-digit',
            minute: '2-digit',
          })
          const propose = d.my_offer_status === 'propose'
          return (
            <li
              key={d.need_id}
              className="rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-3.5"
              style={{ borderLeftColor: '#f6b52e', borderLeftWidth: 6 }}
            >
              <p className="font-bold text-[var(--forest)]">
                {d.direction === 'aller' ? 'Aller' : 'Retour'} · {j}
              </p>
              <p className="text-sm text-gray-700">
                {[d.activity_label, d.place_label].filter(Boolean).join(' · ')}
              </p>
              <p className="text-sm text-gray-700">
                {d.children_count} enfant{d.children_count > 1 ? 's' : ''}
                {d.meeting_point_label
                  ? ` · rendez-vous ${d.meeting_point_label}`
                  : d.departure_zone
                    ? ` · départ ${d.departure_zone}`
                    : ''}
              </p>
              <p className="mt-0.5 text-xs text-gray-500">
                Demandé par {d.parent_first_name ?? 'un parent'}
                {d.hub_name ? ` · cercle ${d.hub_name}` : ''}
              </p>
              {propose ? (
                <div className="mt-2 rounded-xl bg-[#e3f4e8] p-2.5 text-sm text-[#1d6b3c]">
                  <p>
                    Vous avez dit « Je peux ». Le parent doit encore accepter :
                    rien n’est confirmé.
                  </p>
                  <button
                    type="button"
                    disabled={occupe === d.need_id}
                    onClick={() => void repondre(d.need_id, true)}
                    className="mt-1 text-xs font-semibold underline disabled:opacity-60"
                  >
                    Retirer ma réponse
                  </button>
                </div>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={occupe === d.need_id}
                    onClick={() => void repondre(d.need_id, false)}
                    className="btn-lagoon px-3.5 py-1.5 text-sm font-semibold disabled:opacity-60"
                  >
                    Je peux
                  </button>
                  <button
                    type="button"
                    onClick={() => pasCetteFois(d.need_id)}
                    className="btn-ghost px-3.5 py-1.5 text-sm font-semibold"
                  >
                    Pas cette fois
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <p className="text-xs text-gray-500">
        Le prénom de l’enfant et le point de rendez-vous exact arrivent quand le
        parent a accepté. Personne n’est prévenu si vous répondez « Pas cette
        fois ».
      </p>
      {erreur && (
        <p role="alert" className="text-sm text-red-700">
          {erreur}
        </p>
      )}
    </section>
  )
}
