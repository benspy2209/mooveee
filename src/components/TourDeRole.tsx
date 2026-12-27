// Lot 17 (étape 2) : tour de rôle, accord de saison (migration 0065).
// - ProposerTourDeRole : sur un trajet régulier du foyer, « Vous faites ce
//   trajet chaque semaine ? Organisez un tour de rôle. » De 1 à 3 autres
//   familles d'un cercle commun, par jour ou une semaine sur deux.
// - MesToursDeRole (Mon foyer) : accepter en choisissant son activité,
//   ou refuser ; jours à venir ; « Je le fais » sur un jour resté sans
//   conducteur après un désistement ; équilibre de SA famille en mots ;
//   renouveler en un appui.
// Rien n'est posé avant l'accord de toutes les familles.
import { useEffect, useState } from 'react'
import { Repeat } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { messageErreur } from '@/lib/erreurs'

const CARTE =
  'rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 text-sm text-[var(--forest)]'
const JOURS = [
  '',
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
  'Dimanche',
]

function jourIso(iso: string): number {
  const nom = new Date(iso).toLocaleDateString('en-GB', {
    timeZone: 'Europe/Brussels',
    weekday: 'short',
  })
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(nom) + 1
}

function dateCourte(d: string): string {
  return new Date(`${d}T12:00:00`).toLocaleDateString('fr-BE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

interface TrajetRegulier {
  id: string
  activity_id: string
  household_id: string
  direction: 'aller' | 'retour'
}

export function ProposerTourDeRole({ tripId }: { tripId: string }) {
  const [trajet, setTrajet] = useState<TrajetRegulier | null>(null)
  const [ouvert, setOuvert] = useState(false)
  const [cercles, setCercles] = useState<Array<{ id: string; name: string }>>(
    [],
  )
  const [cercle, setCercle] = useState('')
  const [familles, setFamilles] = useState<
    Array<{ household_id: string; label: string }>
  >([])
  const [choisies, setChoisies] = useState<Array<string>>([])
  const [mode, setMode] = useState<'semaines' | 'jours'>('semaines')
  const [jours, setJours] = useState<Array<number>>([])
  const [attribution, setAttribution] = useState<Record<number, string>>({})
  const [fin, setFin] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [fait, setFait] = useState(false)

  useEffect(() => {
    void supabase
      .from('trips')
      .select('id, activity_id, household_id, direction')
      .eq('id', tripId)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.activity_id) setTrajet(data as TrajetRegulier)
      })
  }, [tripId])

  useEffect(() => {
    if (!ouvert || !trajet) return
    void (async () => {
      const { data: u } = await supabase.auth.getUser()
      const { data: hm } = await supabase
        .from('hub_members')
        .select('hub_id, hubs(name)')
        .eq('user_id', u.user?.id ?? '')
        .not('validated_at', 'is', null)
      const liste = (hm ?? []).map((m) => ({
        id: m.hub_id,
        name: m.hubs.name,
      }))
      setCercles(liste)
      if (liste.length > 0) setCercle(liste[0].id)
      const depuis = new Date().toISOString()
      const jusqua = new Date(Date.now() + 28 * 86400_000).toISOString()
      const { data: t } = await supabase
        .from('trips')
        .select('scheduled_at')
        .eq('activity_id', trajet.activity_id)
        .eq('direction', trajet.direction)
        .neq('status', 'annule')
        .gte('scheduled_at', depuis)
        .lt('scheduled_at', jusqua)
      setJours(
        [...new Set((t ?? []).map((x) => jourIso(x.scheduled_at)))].sort(),
      )
      const lendemain = new Date(Date.now() + 86400_000)
        .toISOString()
        .slice(0, 10)
      const { data: f } = await supabase.rpc('default_rotation_end', {
        p_from: lendemain,
      })
      if (typeof f === 'string') setFin(f)
    })()
  }, [ouvert, trajet])

  useEffect(() => {
    if (!cercle) return
    setChoisies([])
    void supabase
      .rpc('rotation_candidate_families', { p_hub: cercle })
      .then(({ data }) => setFamilles(data ?? []))
  }, [cercle])

  if (!trajet || fait) {
    return fait ? (
      <p className={CARTE}>
        Proposition envoyée. Rien n’est posé dans les calendriers avant l’accord
        de chaque famille.
      </p>
    ) : null
  }

  const participants = [
    { household_id: trajet.household_id, label: 'Nous' },
    ...familles.filter((f) => choisies.includes(f.household_id)),
  ]

  async function proposer() {
    if (!trajet) return
    setErreur(null)
    const slots =
      mode === 'jours'
        ? jours.map((j) => ({
            weekday: j,
            household_id: attribution[j] ?? trajet.household_id,
          }))
        : null
    const { error } = await supabase.rpc('propose_rotation', {
      p_trip: trajet.id,
      p_hub: cercle,
      p_households: choisies,
      p_pattern: mode,
      p_slots: slots,
      p_ends_on: fin,
    })
    if (error) setErreur(messageErreur(error))
    else setFait(true)
  }

  if (!ouvert) {
    return (
      <section className={CARTE}>
        <h3 className="flex items-center gap-2 font-bold">
          <Repeat aria-hidden className="h-5 w-5" />
          Vous faites ce trajet chaque semaine ?
        </h3>
        <p className="mt-1 text-gray-700">
          Organisez un tour de rôle avec une à trois familles de votre cercle :
          on se met d’accord une fois pour la saison.
        </p>
        <button
          type="button"
          onClick={() => setOuvert(true)}
          className="btn-lagoon mt-3 px-4 py-2 text-sm font-semibold"
        >
          Organiser un tour de rôle
        </button>
      </section>
    )
  }

  return (
    <section className={`${CARTE} space-y-4`}>
      <h3 className="flex items-center gap-2 font-bold">
        <Repeat aria-hidden className="h-5 w-5" />
        Tour de rôle
      </h3>
      <label className="block">
        Cercle
        <select
          value={cercle}
          onChange={(e) => setCercle(e.target.value)}
          className="mt-1 w-full field-lagoon px-3 py-2"
        >
          {cercles.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>Avec quelles familles ? (1 à 3)</legend>
        {familles.length === 0 && (
          <p className="text-gray-600">Aucune autre famille dans ce cercle.</p>
        )}
        {familles.map((f) => (
          <label key={f.household_id} className="mt-1 flex items-center gap-2">
            <input
              type="checkbox"
              checked={choisies.includes(f.household_id)}
              disabled={
                !choisies.includes(f.household_id) && choisies.length >= 3
              }
              onChange={(e) =>
                setChoisies((c) =>
                  e.target.checked
                    ? [...c, f.household_id]
                    : c.filter((x) => x !== f.household_id),
                )
              }
            />
            {f.label}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Comment ?</legend>
        <label className="mt-1 flex items-center gap-2">
          <input
            type="radio"
            checked={mode === 'semaines'}
            onChange={() => setMode('semaines')}
          />
          Chacun sa semaine, à tour de rôle
        </label>
        <label className="mt-1 flex items-center gap-2">
          <input
            type="radio"
            checked={mode === 'jours'}
            disabled={jours.length === 0}
            onChange={() => setMode('jours')}
          />
          Chacun ses jours (« je fais le mardi, tu fais le jeudi »)
        </label>
      </fieldset>
      {mode === 'jours' &&
        jours.map((j) => (
          <label key={j} className="block">
            {JOURS[j]}
            <select
              value={attribution[j] ?? trajet.household_id}
              onChange={(e) =>
                setAttribution((a) => ({ ...a, [j]: e.target.value }))
              }
              className="mt-1 w-full field-lagoon px-3 py-2"
            >
              {participants.map((p) => (
                <option key={p.household_id} value={p.household_id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
        ))}
      <label className="block">
        Jusqu’au
        <input
          type="date"
          value={fin}
          onChange={(e) => setFin(e.target.value)}
          className="mt-1 w-full field-lagoon px-3 py-2"
        />
        <span className="block text-gray-600">
          Par défaut jusqu’aux prochaines vacances. Renouvelable en un appui.
        </span>
      </label>
      <button
        type="button"
        disabled={choisies.length === 0 || !cercle || !fin}
        onClick={() => void proposer()}
        className="btn-lagoon px-4 py-2 text-sm font-semibold"
      >
        Proposer aux familles
      </button>
      {erreur && <p className="text-red-700">{erreur}</p>}
    </section>
  )
}

interface Accord {
  agreement_id: string
  label: string
  direction: string
  pattern: string
  status: string
  starts_on: string
  ends_on: string
  hub_name: string
  families: string
  awaiting_me: boolean
  waiting_count: number
  balance: string
}

interface Jour {
  on_date: string
  family: string
  mine: boolean
  trip_id: string | null
  sans_conducteur: boolean
  state: string
}

function AccordCarte({ a, onChange }: { a: Accord; onChange: () => void }) {
  const [jours, setJours] = useState<Array<Jour>>([])
  const [activites, setActivites] = useState<
    Array<{ id: string; label: string }>
  >([])
  const [activite, setActivite] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    if (a.status === 'actif') {
      void supabase
        .rpc('rotation_upcoming', { p_agreement: a.agreement_id })
        .then(({ data }) => setJours(data ?? []))
    }
    if (a.awaiting_me) {
      void supabase
        .from('activities')
        .select('id, label')
        .order('label')
        .then(({ data }) => {
          setActivites(data ?? [])
          const meme = (data ?? []).find((x) => x.label === a.label)
          setActivite(meme?.id ?? data?.[0]?.id ?? '')
        })
    }
  }, [a])

  async function appel(p: PromiseLike<{ error: { message: string } | null }>) {
    setErreur(null)
    const { error } = await p
    if (error) setErreur(messageErreur(error))
    onChange()
  }

  const finProche =
    a.status === 'actif' &&
    new Date(`${a.ends_on}T12:00:00`).getTime() - Date.now() < 14 * 86400_000

  return (
    <li className={CARTE}>
      <p className="font-bold">
        {a.label} · {a.direction === 'aller' ? 'aller' : 'retour'}
      </p>
      <p className="text-gray-700">
        {a.families} · cercle {a.hub_name} ·{' '}
        {a.pattern === 'jours' ? 'chacun ses jours' : 'chacun sa semaine'} ·
        jusqu’au {dateCourte(a.ends_on)}
      </p>

      {a.status === 'propose' && a.awaiting_me && (
        <div className="mt-3 space-y-2">
          <label className="block">
            Pour quelle activité de votre foyer ?
            <select
              value={activite}
              onChange={(e) => setActivite(e.target.value)}
              className="mt-1 w-full field-lagoon px-3 py-2"
            >
              {activites.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!activite}
              onClick={() =>
                void appel(
                  supabase.rpc('accept_rotation', {
                    p_agreement: a.agreement_id,
                    p_activity: activite,
                  }),
                )
              }
              className="btn-lagoon px-4 py-2 text-sm font-semibold"
            >
              J’accepte
            </button>
            <button
              type="button"
              onClick={() =>
                void appel(
                  supabase.rpc('decline_rotation', {
                    p_agreement: a.agreement_id,
                  }),
                )
              }
              className="px-4 py-2 text-sm font-semibold underline"
            >
              Non merci
            </button>
          </div>
        </div>
      )}
      {a.status === 'propose' && !a.awaiting_me && (
        <p className="mt-2 text-gray-700">
          En attente de {a.waiting_count} famille
          {a.waiting_count > 1 ? 's' : ''}. Rien n’est posé avant l’accord de
          toutes.
        </p>
      )}

      {a.status === 'actif' && (
        <>
          <p className="mt-2">
            Votre équilibre : <strong>{a.balance}</strong>
          </p>
          <ul className="mt-2 space-y-1">
            {jours.map((j) => (
              <li
                key={j.on_date}
                className="flex items-center justify-between rounded-xl bg-[var(--menthe)] px-3 py-1.5"
              >
                <span>
                  {dateCourte(j.on_date)} ·{' '}
                  {j.sans_conducteur
                    ? 'sans conducteur'
                    : j.mine
                      ? 'vous conduisez'
                      : j.family}
                  {j.state === 'a_completer' && ' · à compléter'}
                </span>
                {j.sans_conducteur && j.trip_id && (
                  <button
                    type="button"
                    onClick={() =>
                      void appel(
                        supabase.rpc('rotation_take_over', {
                          p_trip: j.trip_id ?? '',
                        }),
                      )
                    }
                    className="btn-lagoon px-3 py-1 text-xs font-semibold"
                  >
                    Je le fais
                  </button>
                )}
              </li>
            ))}
          </ul>
          {jours.some((j) => j.state === 'a_completer') && (
            <p className="mt-2 text-gray-600">
              « À compléter » : ce jour-là, la famille n’a pas encore ce trajet
              dans son calendrier, ou il a déjà un autre conducteur.
            </p>
          )}
          <p className="mt-2 text-gray-600">
            Un empêchement ? Ouvrez le trajet et désistez-vous : les autres
            familles de l’accord peuvent le reprendre.
          </p>
          {finProche && (
            <button
              type="button"
              onClick={() =>
                void appel(
                  supabase.rpc('renew_rotation', {
                    p_agreement: a.agreement_id,
                  }),
                )
              }
              className="btn-lagoon mt-2 px-4 py-2 text-sm font-semibold"
            >
              Renouveler jusqu’aux prochaines vacances
            </button>
          )}
        </>
      )}
      {erreur && <p className="mt-2 text-red-700">{erreur}</p>}
    </li>
  )
}

export function MesToursDeRole() {
  const [accords, setAccords] = useState<Array<Accord>>([])
  const [cle, setCle] = useState(0)

  useEffect(() => {
    void supabase
      .rpc('rotation_overview')
      .then(({ data }) => setAccords((data ?? []) as Array<Accord>))
  }, [cle])

  if (accords.length === 0) return null
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 font-bold text-[var(--forest)]">
        <Repeat aria-hidden className="h-5 w-5" />
        Tours de rôle
      </h3>
      <ul className="space-y-3">
        {accords.map((a) => (
          <AccordCarte
            key={a.agreement_id}
            a={a}
            onChange={() => setCle((c) => c + 1)}
          />
        ))}
      </ul>
    </section>
  )
}
