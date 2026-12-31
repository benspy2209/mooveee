import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { CircleCheck } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { messageErreur } from '@/lib/erreurs'
import { fromBrusselsWallClock, toBrusselsWallClock } from '@/lib/trips'
import { PlaceField } from '@/components/PlaceField'
import { prochaineOccurrence } from '@/lib/aide-chemin'
import type { PlaceValue } from '@/components/PlaceField'

// Retour du 30/12, B3 : « Laisser ma place visible », même logique que le
// reste. Je choisis le moment, le trajet (un lieu de l'annuaire ou un de
// mes trajets réguliers) et le nombre de places. Le départ montré au
// cercle est un lieu PUBLIC : un point de rendez-vous du cercle, ou mon
// point habituel (C4). Jamais le domicile, plus de texte libre.

export interface TrajetRegulier {
  id: string
  label: string
  weekdays: Array<number>
  depart_time: string
  to_zone: string | null
  to_place_id: string | null
  from_place_id: string | null
  seats: number
  to_place: { label: string } | null
}

interface PointPublic {
  cle: string
  label: string
  meetingPointId: string | null
  placeId: string | null
  zone: string | null
}

type Moment = 'maintenant' | 'aujourdhui' | 'demain' | 'autre'

const p2 = (n: number) => String(n).padStart(2, '0')

function murale(decalageMin = 0) {
  return toBrusselsWallClock(new Date(Date.now() + decalageMin * 60_000))
}

export function LaisserMaPlace({
  userId,
  householdId,
  cercles,
  reguliers,
  initial,
  onCreated,
  onClose,
}: {
  userId: string
  householdId: string
  cercles: Array<{ id: string; name: string }>
  reguliers: Array<TrajetRegulier>
  initial?: { moment?: Moment; regulierId?: string; destination?: PlaceValue }
  onCreated: () => void
  onClose: () => void
}) {
  const [hubId, setHubId] = useState(cercles[0]?.id ?? '')
  const [moment, setMoment] = useState<Moment>(initial?.moment ?? 'maintenant')
  const [heure, setHeure] = useState(() => {
    const w = murale(60)
    return `${p2(w.hh)}:${p2(w.mm)}`
  })
  const [date, setDate] = useState('')
  const [regulierId, setRegulierId] = useState<string | null>(
    initial?.regulierId ?? null,
  )
  const [destination, setDestination] = useState<PlaceValue>(
    initial?.destination ?? { placeId: null, label: '' },
  )
  const [places, setPlaces] = useState(1)
  const [points, setPoints] = useState<Array<PointPublic>>([])
  const [depart, setDepart] = useState<string>('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const regulier = reguliers.find((r) => r.id === regulierId) ?? null

  // Départs publics proposés : mon point habituel, puis les points de
  // rendez-vous validés du cercle choisi.
  useEffect(() => {
    if (!hubId) return
    void Promise.all([
      supabase
        .from('households')
        .select(
          'usual_place_id, places:usual_place_id (id, label, municipality)',
        )
        .eq('id', householdId)
        .maybeSingle(),
      supabase
        .from('meeting_points')
        .select('id, label, is_default')
        .eq('hub_id', hubId)
        .eq('statut', 'valide')
        .order('is_default', { ascending: false }),
    ]).then(([foyer, mps]) => {
      const liste: Array<PointPublic> = []
      const habituel = foyer.data?.places
      if (habituel) {
        liste.push({
          cle: `place:${habituel.id}`,
          label: `${habituel.label} (mon point habituel)`,
          meetingPointId: null,
          placeId: habituel.id,
          zone: (habituel.municipality ?? habituel.label).slice(0, 60),
        })
      }
      for (const mp of mps.data ?? []) {
        liste.push({
          cle: `mp:${mp.id}`,
          label: mp.label,
          meetingPointId: mp.id,
          placeId: null,
          zone: null,
        })
      }
      setPoints(liste)
      setDepart((d) =>
        liste.some((p) => p.cle === d) ? d : (liste[0]?.cle ?? ''),
      )
    })
  }, [hubId, householdId])

  // Un trajet régulier remplit l'heure et les places.
  useEffect(() => {
    if (!regulier) return
    setHeure(regulier.depart_time.slice(0, 5))
    setPlaces(Math.max(1, regulier.seats))
  }, [regulier])

  function quand(): Date | null {
    if (moment === 'maintenant') {
      const w = murale(5)
      return fromBrusselsWallClock(w)
    }
    if (regulier && moment === 'autre') {
      const w = prochaineOccurrence(
        regulier.weekdays,
        regulier.depart_time,
        murale(),
      )
      return w ? fromBrusselsWallClock(w) : null
    }
    const [hh, mm] = heure.split(':').map(Number)
    if (Number.isNaN(hh) || Number.isNaN(mm)) return null
    if (moment === 'autre') {
      if (!date) return null
      const [y, m, d] = date.split('-').map(Number)
      return fromBrusselsWallClock({ y, m, d, hh, mm })
    }
    const w = murale(moment === 'demain' ? 24 * 60 : 0)
    return fromBrusselsWallClock({ y: w.y, m: w.m, d: w.d, hh, mm })
  }

  async function publier(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setErreur(null)
    const at = quand()
    if (!at) {
      setErreur('Choisissez le jour et l’heure.')
      return
    }
    if (at.getTime() <= Date.now() - 60_000) {
      setErreur('Choisissez un moment à venir.')
      return
    }
    const versLabel = regulier
      ? (regulier.to_place?.label ?? regulier.to_zone ?? regulier.label)
      : destination.label.trim()
    const versPlace = regulier ? regulier.to_place_id : destination.placeId
    if (!regulier && !destination.placeId) {
      setErreur('Choisissez où vous allez dans la liste des lieux.')
      return
    }
    const point = points.find((p) => p.cle === depart) ?? null
    if (!point) {
      setErreur(
        'Il faut un départ public : choisissez votre point habituel dans Mon foyer, ou demandez un point de rendez-vous au cercle.',
      )
      return
    }
    setEnvoi(true)
    const { error } = await supabase.from('trips').insert({
      household_id: householdId,
      activity_id: null,
      hub_id: hubId,
      direction: 'aller',
      status: 'couvert_ouvert',
      driver_id: userId,
      scheduled_at: at.toISOString(),
      origin_label: point.meetingPointId
        ? point.label
        : point.label.replace(/ \(mon point habituel\)$/, ''),
      origin_place_id: point.placeId,
      meeting_point_id: point.meetingPointId,
      departure_zone: point.zone,
      destination_label: versLabel,
      destination_place_id: versPlace,
      has_children: false,
      published_to_hub: true,
      seats_total: places,
      seats_available: places,
    })
    setEnvoi(false)
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    onCreated()
  }

  const momentChoix: Array<{ v: Moment; l: string }> = [
    { v: 'maintenant', l: 'Maintenant' },
    { v: 'aujourdhui', l: 'Aujourd’hui' },
    { v: 'demain', l: 'Demain' },
    { v: 'autre', l: regulier ? 'Prochain' : 'Autre jour' },
  ]

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-4 pb-24 sm:items-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Laisser ma place visible"
    >
      <form
        onSubmit={(e) => void publier(e)}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85vh] w-full max-w-md space-y-4 overflow-y-auto rounded-3xl bg-[var(--creme)] p-5 text-sm text-[var(--forest)] shadow-xl"
      >
        <div>
          <h2 className="display-title text-2xl leading-tight">
            Laisser ma place visible
          </h2>
          <p className="mt-1 text-gray-600">
            Les familles du cercle voient où vous allez et quand. Elles peuvent
            vous demander une place : rien n’est confirmé sans vous.
          </p>
        </div>

        <fieldset>
          <legend className="mb-1.5 font-bold">Quand ?</legend>
          <div className="flex flex-wrap gap-2">
            {momentChoix.map((m) => (
              <button
                key={m.v}
                type="button"
                onClick={() => setMoment(m.v)}
                className={`rounded-full px-3.5 py-1.5 font-semibold ${
                  moment === m.v
                    ? 'bg-[var(--forest)] text-white'
                    : 'border border-[var(--bordure)] bg-white'
                }`}
              >
                {m.l}
              </button>
            ))}
          </div>
          {moment === 'autre' && !regulier && (
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-label="Jour"
              className="mt-2 rounded-xl border border-[var(--bordure)] bg-white px-3 py-2"
            />
          )}
          {moment !== 'maintenant' && !(moment === 'autre' && regulier) && (
            <input
              type="time"
              value={heure}
              onChange={(e) => setHeure(e.target.value)}
              aria-label="Heure de départ"
              className="mt-2 ml-2 rounded-xl border border-[var(--bordure)] bg-white px-3 py-2"
            />
          )}
        </fieldset>

        <fieldset>
          <legend className="mb-1.5 font-bold">Où allez-vous ?</legend>
          {reguliers.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {reguliers.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() =>
                    setRegulierId((id) => (id === r.id ? null : r.id))
                  }
                  className={`rounded-full px-3.5 py-1.5 font-semibold ${
                    regulierId === r.id
                      ? 'bg-[var(--forest)] text-white'
                      : 'border border-[var(--bordure)] bg-white'
                  }`}
                >
                  {r.label} · {r.depart_time.slice(0, 5)}
                </button>
              ))}
            </div>
          )}
          {!regulier && (
            <PlaceField
              id="laisser-place-vers"
              householdId={householdId}
              value={destination}
              onChange={setDestination}
              placeholder="Un lieu de l’annuaire (école, club, gare…)"
              aide="Choisissez un lieu dans la liste."
            />
          )}
        </fieldset>

        <fieldset>
          <legend className="mb-1.5 font-bold">Départ montré au cercle</legend>
          {points.length === 0 ? (
            <p className="text-gray-600">
              Aucun lieu public pour l’instant : choisissez votre point habituel
              dans Mon foyer.
            </p>
          ) : (
            <select
              value={depart}
              onChange={(e) => setDepart(e.target.value)}
              className="w-full rounded-xl border border-[var(--bordure)] bg-white px-3 py-2"
            >
              {points.map((p) => (
                <option key={p.cle} value={p.cle}>
                  {p.label}
                </option>
              ))}
            </select>
          )}
          <p className="mt-1 text-xs text-gray-600">
            Un lieu public, jamais votre domicile.
          </p>
        </fieldset>

        <div className="flex items-center gap-3">
          <span className="font-bold">Places offertes</span>
          <button
            type="button"
            aria-label="Une place de moins"
            onClick={() => setPlaces((n) => Math.max(1, n - 1))}
            className="h-9 w-9 rounded-full border border-[var(--bordure)] bg-white text-lg font-bold"
          >
            −
          </button>
          <span className="w-6 text-center text-lg font-bold">{places}</span>
          <button
            type="button"
            aria-label="Une place de plus"
            onClick={() => setPlaces((n) => Math.min(6, n + 1))}
            className="h-9 w-9 rounded-full border border-[var(--bordure)] bg-white text-lg font-bold"
          >
            +
          </button>
        </div>

        {cercles.length > 1 && (
          <label className="block">
            <span className="mb-1 block font-bold">Dans quel cercle ?</span>
            <select
              value={hubId}
              onChange={(e) => setHubId(e.target.value)}
              className="w-full rounded-xl border border-[var(--bordure)] bg-white px-3 py-2"
            >
              {cercles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {erreur && (
          <p role="alert" className="text-red-700">
            {erreur}
          </p>
        )}

        <button
          type="submit"
          disabled={envoi}
          className="flex w-full items-center justify-center gap-2 btn-lagoon px-4 py-3 text-base font-semibold disabled:opacity-60"
        >
          <CircleCheck aria-hidden className="h-5 w-5" />
          {envoi ? 'Publication…' : 'Rendre ma place visible'}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="w-full text-center text-gray-600 underline"
        >
          Annuler
        </button>
      </form>
    </div>
  )
}
