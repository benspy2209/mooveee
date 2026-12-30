// Lot 17 (étape 2) : tour de rôle (migrations 0065, 0073).
// - ProposerTourDeRole : sur un trajet régulier du foyer, de 1 à 3 autres
//   familles d'un cercle commun. Deux types : « Toute l'année » (chacun sa
//   semaine ou chacun ses jours, jusqu'aux prochaines vacances) ou « Stage
//   ou vacances » (du … au …, tous les jours, chacun sa journée ou aller et
//   retour séparés). Mooveee propose un tableau équilibré.
// - MesToursDeRole (Mon foyer) : relire le tableau, changer une case
//   (« Échanger ») avant d'accepter, accepter en choisissant son activité
//   ou refuser ; jours à venir ; « Je le fais » sur un jour resté sans
//   conducteur après un désistement ; équilibre de SA famille en mots ;
//   renouveler en un appui (« Toute l'année » seulement).
// - TourDeRoleActivite : accès depuis la carte d'une activité.
// Rien n'est posé avant l'accord de toutes les familles.
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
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

// Dates « AAAA-MM-JJ » sans fuseau : calcul en UTC à midi.
function plusJours(d: string, n: number): string {
  const x = new Date(`${d}T12:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}

function jourDeSemaine(d: string): number {
  return ((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7) + 1
}

interface Case {
  date: string
  direction: 'aller' | 'retour'
  famille: number
}

// Même calcul que rotation_stage_table (0073) : cases dans l'ordre (date,
// aller puis retour), famille = rang de la case modulo le nombre.
export function tableauStage(
  debut: string,
  fin: string,
  partage: 'journee' | 'aller_retour',
  nbFamilles: number,
  weekEnd: boolean,
): Array<Case> {
  const cases: Array<Case> = []
  if (!debut || !fin || fin < debut || nbFamilles < 1) return cases
  let i = 0
  for (let d = debut; d <= fin && i < 31; d = plusJours(d, 1)) {
    if (!weekEnd && jourDeSemaine(d) >= 6) continue
    for (const direction of ['aller', 'retour'] as const) {
      const k =
        partage === 'aller_retour'
          ? 2 * i + (direction === 'retour' ? 1 : 0)
          : i
      cases.push({ date: d, direction, famille: k % nbFamilles })
    }
    i += 1
  }
  return cases
}

// Tableau jour par jour, aller et retour. `action` : contrôle optionnel
// par case (« Échanger »).
function TableauCases({
  cases,
  action,
}: {
  cases: Array<{ date: string; direction: string; libelle: string }>
  action?: (date: string, direction: 'aller' | 'retour') => ReactNode
}) {
  const dates = [...new Set(cases.map((c) => c.date))]
  return (
    <table className="mt-2 w-full border-separate border-spacing-y-1 text-left">
      <thead>
        <tr className="text-gray-600">
          <th className="font-normal">Jour</th>
          <th className="font-normal">Aller</th>
          <th className="font-normal">Retour</th>
        </tr>
      </thead>
      <tbody>
        {dates.map((d) => (
          <tr key={d}>
            <td className="pr-2 align-top">{dateCourte(d)}</td>
            {(['aller', 'retour'] as const).map((dir) => {
              const c = cases.find((x) => x.date === d && x.direction === dir)
              return (
                <td key={dir} className="pr-2 align-top">
                  {c ? c.libelle : '—'}
                  {c && action?.(d, dir)}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

interface TrajetRegulier {
  id: string
  activity_id: string
  household_id: string
  direction: 'aller' | 'retour'
}

interface Cercle {
  hub_id: string
  name: string
  other_families: number
}

export function ProposerTourDeRole({ tripId }: { tripId: string }) {
  const [trajet, setTrajet] = useState<TrajetRegulier | null>(null)
  const [ouvert, setOuvert] = useState(false)
  const [cercles, setCercles] = useState<Array<Cercle>>([])
  const [cercle, setCercle] = useState('')
  const [familles, setFamilles] = useState<
    Array<{ household_id: string; label: string }>
  >([])
  const [familleChargees, setFamillesChargees] = useState(false)
  const [choisies, setChoisies] = useState<Array<string>>([])
  const [type, setType] = useState<'annee' | 'stage'>('annee')
  const [mode, setMode] = useState<'semaines' | 'jours'>('semaines')
  const [partage, setPartage] = useState<'journee' | 'aller_retour'>(
    'aller_retour',
  )
  const [debut, setDebut] = useState('')
  const [finStage, setFinStage] = useState('')
  const [weekEnd, setWeekEnd] = useState(false)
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
    if (window.location.hash === '#tour-de-role') setOuvert(true)
  }, [tripId])

  useEffect(() => {
    if (!ouvert || !trajet) return
    void (async () => {
      // 0073 : les cercles qui comptent le plus d'autres familles d'abord.
      // Avant, le premier cercle renvoyé (ordre non défini) était
      // présélectionné : un parent membre d'un cercle « En démarrage »
      // voyait « Aucune autre famille » alors que son club en comptait trois.
      const { data: c, error } = await supabase.rpc('rotation_my_circles')
      if (error) setErreur(messageErreur(error))
      const liste = c ?? []
      setCercles(liste)
      if (liste.length > 0) setCercle(liste[0].hub_id)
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
    setFamillesChargees(false)
    void supabase
      .rpc('rotation_candidate_families', { p_hub: cercle })
      .then(({ data, error }) => {
        if (error) setErreur(messageErreur(error))
        setFamilles(data ?? [])
        setFamillesChargees(true)
      })
  }, [cercle])

  if (!trajet || fait) {
    return fait ? (
      <p className={CARTE}>
        Proposition envoyée. Chaque famille peut relire le tableau dans Mon
        foyer et changer une case avant d’accepter. Rien n’est posé dans les
        calendriers avant l’accord de toutes.
      </p>
    ) : null
  }

  const participants = [
    { household_id: trajet.household_id, label: 'Nous' },
    ...familles.filter((f) => choisies.includes(f.household_id)),
  ]
  const joursPossibles = jours.length >= 2
  const cases =
    type === 'stage'
      ? tableauStage(debut, finStage, partage, participants.length, weekEnd)
      : []
  const nomCercle = cercles.find((c) => c.hub_id === cercle)?.name ?? ''

  async function proposer() {
    if (!trajet) return
    setErreur(null)
    if (type === 'stage') {
      const { error } = await supabase.rpc('propose_rotation_stage', {
        p_trip: trajet.id,
        p_hub: cercle,
        p_households: choisies,
        p_split: partage,
        p_starts_on: debut,
        p_ends_on: finStage,
        p_weekend: weekEnd,
      })
      if (error) setErreur(messageErreur(error))
      else setFait(true)
      return
    }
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
      <section id="tour-de-role" className={CARTE}>
        <h3 className="flex items-center gap-2 font-bold">
          <Repeat aria-hidden className="h-5 w-5" />
          Partager ce trajet à tour de rôle
        </h3>
        <p className="mt-1 text-gray-700">
          Toute l’année ou le temps d’un stage : avec une à trois familles de
          votre cercle, Mooveee propose un tableau équilibré, chaque famille le
          relit et l’accepte.
        </p>
        <button
          type="button"
          onClick={() => setOuvert(true)}
          className="btn-lagoon mt-3 w-full px-4 py-2.5 text-sm font-semibold"
        >
          Organiser un tour de rôle
        </button>
      </section>
    )
  }

  return (
    <section id="tour-de-role" className={`${CARTE} space-y-4`}>
      <h3 className="flex items-center gap-2 font-bold">
        <Repeat aria-hidden className="h-5 w-5" />
        Tour de rôle
      </h3>
      <fieldset>
        <legend className="font-semibold">Pour quelle période ?</legend>
        <label className="mt-1 flex items-center gap-2">
          <input
            type="radio"
            checked={type === 'annee'}
            onChange={() => setType('annee')}
          />
          Toute l’année (jusqu’aux prochaines vacances, renouvelable)
        </label>
        <label className="mt-1 flex items-center gap-2">
          <input
            type="radio"
            checked={type === 'stage'}
            onChange={() => setType('stage')}
          />
          Stage ou vacances (du … au …, chaque jour)
        </label>
      </fieldset>
      <label className="block">
        Cercle
        <select
          value={cercle}
          onChange={(e) => setCercle(e.target.value)}
          className="mt-1 w-full field-lagoon px-3 py-2"
        >
          {cercles.map((c) => (
            <option key={c.hub_id} value={c.hub_id}>
              {c.name} ·{' '}
              {c.other_families === 0
                ? 'aucune autre famille'
                : c.other_families === 1
                  ? '1 autre famille'
                  : `${c.other_families} autres familles`}
            </option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>Avec quelles familles ? (1 à 3)</legend>
        {familleChargees && familles.length === 0 && (
          <p className="text-gray-600">
            Aucune autre famille validée dans le cercle {nomCercle}. Choisissez
            un autre cercle ou invitez une famille.
          </p>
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

      {type === 'annee' ? (
        <>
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
                disabled={!joursPossibles}
                onChange={() => setMode('jours')}
              />
              Chacun ses jours (« je fais le mardi, tu fais le jeudi »)
            </label>
            {!joursPossibles && (
              <p className="ml-6 text-gray-600">
                Possible seulement si l’activité a lieu plusieurs jours par
                semaine
                {jours.length === 0 &&
                  ' (aucun trajet prévu dans les quatre prochaines semaines)'}
                .
              </p>
            )}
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
              Par défaut jusqu’aux prochaines vacances. Renouvelable en un
              appui.
            </span>
          </label>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              Du
              <input
                type="date"
                value={debut}
                onChange={(e) => {
                  setDebut(e.target.value)
                  if (
                    e.target.value &&
                    (!finStage || finStage < e.target.value)
                  )
                    setFinStage(plusJours(e.target.value, 4))
                }}
                className="mt-1 w-full field-lagoon px-3 py-2"
              />
            </label>
            <label className="block">
              Au
              <input
                type="date"
                value={finStage}
                onChange={(e) => setFinStage(e.target.value)}
                className="mt-1 w-full field-lagoon px-3 py-2"
              />
            </label>
          </div>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={weekEnd}
              onChange={(e) => setWeekEnd(e.target.checked)}
            />
            Compter aussi le samedi et le dimanche
          </label>
          <fieldset>
            <legend>Comment partager ?</legend>
            <label className="mt-1 flex items-center gap-2">
              <input
                type="radio"
                checked={partage === 'journee'}
                onChange={() => setPartage('journee')}
              />
              Chacun sa journée (la même famille fait l’aller et le retour)
            </label>
            <label className="mt-1 flex items-center gap-2">
              <input
                type="radio"
                checked={partage === 'aller_retour'}
                onChange={() => setPartage('aller_retour')}
              />
              Aller et retour séparés (« je fais l’aller, tu fais le retour »,
              en alternance)
            </label>
          </fieldset>
          {cases.length > 0 && choisies.length > 0 && (
            <div>
              <p className="font-semibold">Tableau proposé par Mooveee</p>
              <p className="text-gray-600">
                Équilibré entre les familles. Chacune pourra changer une case
                avant d’accepter.
              </p>
              <TableauCases
                cases={cases.map((c) => ({
                  date: c.date,
                  direction: c.direction,
                  libelle: participants[c.famille].label,
                }))}
              />
            </div>
          )}
        </>
      )}

      <button
        type="button"
        disabled={
          choisies.length === 0 ||
          !cercle ||
          (type === 'annee' ? !fin : cases.length === 0)
        }
        onClick={() => void proposer()}
        className="btn-lagoon px-4 py-2 text-sm font-semibold"
      >
        Proposer aux familles
      </button>
      {erreur && <p className="text-red-700">{erreur}</p>}
    </section>
  )
}

// Carte d'une activité : ouvre le formulaire sur le prochain trajet.
export function TourDeRoleActivite({ activityId }: { activityId: string }) {
  const [tripId, setTripId] = useState<string | null>(null)

  useEffect(() => {
    void supabase
      .from('trips')
      .select('id')
      .eq('activity_id', activityId)
      .neq('status', 'annule')
      .gte('scheduled_at', new Date().toISOString())
      .order('scheduled_at')
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setTripId(data?.id ?? null))
  }, [activityId])

  if (!tripId) return null
  return (
    <Link
      to="/trajet/$id"
      params={{ id: tripId }}
      hash="tour-de-role"
      className="btn-ghost inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm"
    >
      <Repeat aria-hidden className="h-4 w-4" />
      Tour de rôle
    </Link>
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
  kind: string
  split: string
}

interface Jour {
  on_date: string
  direction: 'aller' | 'retour'
  family: string
  driver_household_id: string
  mine: boolean
  trip_id: string | null
  sans_conducteur: boolean
  state: string
}

function AccordCarte({ a, onChange }: { a: Accord; onChange: () => void }) {
  const [jours, setJours] = useState<Array<Jour>>([])
  const [familles, setFamilles] = useState<
    Array<{ household_id: string; label: string; mine: boolean }>
  >([])
  const [activites, setActivites] = useState<
    Array<{ id: string; label: string }>
  >([])
  const [activite, setActivite] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const stage = a.kind === 'stage'

  useEffect(() => {
    if (a.status === 'actif' || (stage && a.status === 'propose')) {
      void supabase
        .rpc('rotation_upcoming', { p_agreement: a.agreement_id })
        .then(({ data }) => setJours((data ?? []) as Array<Jour>))
    }
    if (stage && a.status === 'propose') {
      void supabase
        .rpc('rotation_families', { p_agreement: a.agreement_id })
        .then(({ data }) => setFamilles(data ?? []))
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
  }, [a, stage])

  async function appel(p: PromiseLike<{ error: { message: string } | null }>) {
    setErreur(null)
    const { error } = await p
    if (error) setErreur(messageErreur(error))
    onChange()
  }

  const finProche =
    !stage &&
    a.status === 'actif' &&
    new Date(`${a.ends_on}T12:00:00`).getTime() - Date.now() < 14 * 86400_000

  const libelle = (j: Jour) => (j.mine ? 'Nous' : j.family)

  return (
    <li className={CARTE}>
      <p className="font-bold">
        {a.label}
        {stage
          ? ` · stage du ${dateCourte(a.starts_on)} au ${dateCourte(a.ends_on)}`
          : ` · ${a.direction === 'aller' ? 'aller' : 'retour'}`}
      </p>
      <p className="text-gray-700">
        {a.families} · cercle {a.hub_name} ·{' '}
        {stage
          ? a.split === 'aller_retour'
            ? 'aller et retour séparés'
            : 'chacun sa journée'
          : `${a.pattern === 'jours' ? 'chacun ses jours' : 'chacun sa semaine'} · jusqu’au ${dateCourte(a.ends_on)}`}
      </p>

      {stage && a.status === 'propose' && jours.length > 0 && (
        <div className="mt-3">
          <p className="font-semibold">Tableau proposé</p>
          <p className="text-gray-600">
            Une case ne vous convient pas ? Échangez-la avant d’accepter : les
            autres familles relisent alors le nouveau tableau.
          </p>
          <TableauCases
            cases={jours.map((j) => ({
              date: j.on_date,
              direction: j.direction,
              libelle: libelle(j),
            }))}
            action={(date, direction) => {
              const j = jours.find(
                (x) => x.on_date === date && x.direction === direction,
              )
              if (!j || familles.length === 0) return null
              return (
                <select
                  aria-label={`Échanger ${direction} du ${dateCourte(date)}`}
                  value=""
                  onChange={(e) =>
                    void appel(
                      supabase.rpc('rotation_swap_cell', {
                        p_agreement: a.agreement_id,
                        p_date: date,
                        p_direction: direction,
                        p_household: e.target.value,
                      }),
                    )
                  }
                  className="mt-0.5 block w-full field-lagoon px-1 py-0.5 text-xs"
                >
                  <option value="">Échanger</option>
                  {familles
                    .filter((f) => f.household_id !== j.driver_household_id)
                    .map((f) => (
                      <option key={f.household_id} value={f.household_id}>
                        {f.mine ? 'Nous' : f.label}
                      </option>
                    ))}
                </select>
              )
            }}
          />
        </div>
      )}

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
                key={`${j.on_date}-${j.direction}`}
                className="flex items-center justify-between rounded-xl bg-[var(--menthe)] px-3 py-1.5"
              >
                <span>
                  {dateCourte(j.on_date)}
                  {stage && ` · ${j.direction}`} ·{' '}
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
