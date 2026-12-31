// Retour du 30/12 (E1) : « Mes trajets réguliers », facultatif. Le parent
// note ses propres trajets sans enfant (travail, courses, son sport) pour
// qu'on lui signale une demande d'un cercle sur son chemin. Privés au
// foyer (regular_trips, RLS foyer, 0075) : jamais montrés aux autres
// parents. Une zone (commune, quartier) ou un lieu de l'annuaire suffit :
// jamais d'adresse de travail.
import { useCallback, useEffect, useState } from 'react'
import { Route as RouteIcon } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PlaceField } from '@/components/PlaceField'
import { messageErreur } from '@/lib/erreurs'
import { LIBELLES_JOURS, lundiDe, resumeJours } from '@/lib/trajets-reguliers'
import type { PlaceValue } from '@/components/PlaceField'
import type { TrajetRegulier } from '@/lib/trajets-reguliers'

interface Ligne extends TrajetRegulier {
  to_place_id: string | null
}

/** Trajets réguliers du foyer, au format des fonctions pures. */
export function useTrajetsReguliers(householdId: string | null, cle = 0) {
  const [liste, setListe] = useState<Array<Ligne>>([])
  const [pret, setPret] = useState(false)
  useEffect(() => {
    let actif = true
    if (!householdId) return
    void supabase
      .from('regular_trips')
      .select(
        'id, label, weekdays, depart_time, to_zone, to_place_id, seats, only_week_of, places:to_place_id (label)',
      )
      .eq('household_id', householdId)
      .order('depart_time')
      .then(({ data }) => {
        if (!actif) return
        setListe(
          (data ?? []).map((r) => ({
            id: r.id,
            label: r.label,
            weekdays: r.weekdays,
            depart_time: r.depart_time,
            to_zone: r.to_zone,
            to_place_id: r.to_place_id,
            to_place_label: r.places?.label ?? null,
            seats: r.seats,
            only_week_of: r.only_week_of,
          })),
        )
        setPret(true)
      })
    return () => {
      actif = false
    }
  }, [householdId, cle])
  return { trajets: liste, pret }
}

function aujourdhuiBruxelles(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Brussels',
  }).format(new Date())
}

function Formulaire({
  householdId,
  initial,
  onFini,
}: {
  householdId: string
  initial: Ligne | null
  onFini: () => void
}) {
  const [label, setLabel] = useState(initial?.label ?? '')
  const [jours, setJours] = useState<Array<number>>(
    initial?.weekdays ?? [1, 2, 3, 4, 5],
  )
  const [heure, setHeure] = useState(
    initial?.depart_time.slice(0, 5) ?? '08:00',
  )
  const [lieu, setLieu] = useState<PlaceValue>({
    placeId: initial?.to_place_id ?? null,
    label: initial?.to_place_label ?? initial?.to_zone ?? '',
  })
  const [places, setPlaces] = useState(initial?.seats ?? 1)
  const [chaqueSemaine, setChaqueSemaine] = useState(!initial?.only_week_of)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function enregistrer() {
    setErreur(null)
    if (!label.trim()) return setErreur('Donnez un nom à ce trajet.')
    if (jours.length === 0) return setErreur('Choisissez au moins un jour.')
    if (!lieu.label.trim())
      return setErreur(
        'Indiquez vers où : une commune, un quartier ou un lieu.',
      )
    setOccupe(true)
    const { data: auth } = await supabase.auth.getUser()
    const ligne = {
      household_id: householdId,
      user_id: auth.user?.id ?? null,
      label: label.trim().slice(0, 60),
      weekdays: [...jours].sort((a, b) => a - b),
      depart_time: heure,
      to_place_id: lieu.placeId,
      // Sans lieu de l'annuaire, le texte est une zone (commune,
      // quartier). On ne garde jamais de numéro : pas d'adresse.
      to_zone: lieu.placeId
        ? null
        : lieu.label.replace(/\d+/g, '').trim().slice(0, 80) || null,
      seats: places,
      only_week_of: chaqueSemaine ? null : lundiDe(aujourdhuiBruxelles()),
      updated_at: new Date().toISOString(),
    }
    const { error } = initial
      ? await supabase.from('regular_trips').update(ligne).eq('id', initial.id)
      : await supabase.from('regular_trips').insert(ligne)
    setOccupe(false)
    if (error) return setErreur(messageErreur(error))
    onFini()
  }

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-[var(--bordure)] bg-white/70 p-3">
      <div
        role="group"
        aria-label="Fréquence"
        className="flex gap-1 rounded-full border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-1"
      >
        {([true, false] as const).map((v) => (
          <button
            key={String(v)}
            type="button"
            aria-pressed={chaqueSemaine === v}
            onClick={() => setChaqueSemaine(v)}
            className={`flex-1 rounded-full px-3 py-1.5 text-sm ${
              chaqueSemaine === v
                ? 'btn-lagoon font-semibold'
                : 'font-medium text-[var(--forest)]'
            }`}
          >
            {v ? 'Chaque semaine' : 'Seulement cette semaine'}
          </button>
        ))}
      </div>
      <label className="block text-sm font-medium text-gray-700">
        Nom
        <input
          type="text"
          value={label}
          maxLength={60}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Travail, courses, mon sport…"
          className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
        />
      </label>
      <fieldset>
        <legend className="text-sm font-medium text-gray-700">Jours</legend>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {LIBELLES_JOURS.map((l, i) => {
            const j = i + 1
            const actif = jours.includes(j)
            return (
              <button
                key={l}
                type="button"
                aria-pressed={actif}
                onClick={() =>
                  setJours((js) =>
                    actif ? js.filter((x) => x !== j) : [...js, j],
                  )
                }
                className={`rounded-full px-3 py-1 text-sm ${
                  actif ? 'btn-lagoon font-semibold' : 'btn-ghost'
                }`}
              >
                {l}
              </button>
            )
          })}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-3">
        <label className="block text-sm font-medium text-gray-700">
          Départ
          <input
            type="time"
            value={heure}
            onChange={(e) => setHeure(e.target.value)}
            className="mt-1 block field-lagoon px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Places libres
          <select
            value={places}
            onChange={(e) => setPlaces(Number(e.target.value))}
            className="mt-1 block field-lagoon px-3 py-2 text-sm"
          >
            {[0, 1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div>
        <span className="block text-sm font-medium text-gray-700">Vers où</span>
        <PlaceField
          id={`regulier-${initial?.id ?? 'nouveau'}`}
          householdId={householdId}
          value={lieu}
          onChange={setLieu}
          placeholder="Une commune, un quartier ou un lieu (club, école…)"
          aide="Une zone suffit : jamais l’adresse de votre travail."
        />
      </div>
      {erreur && (
        <p role="alert" className="text-sm text-red-700">
          {erreur}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={occupe}
          onClick={() => void enregistrer()}
          className="btn-lagoon px-3.5 py-1.5 text-sm font-semibold"
        >
          {occupe ? 'Un instant…' : 'Enregistrer'}
        </button>
        <button
          type="button"
          onClick={onFini}
          className="btn-ghost px-3.5 py-1.5 text-sm"
        >
          Annuler
        </button>
      </div>
    </div>
  )
}

export function MesTrajetsReguliers({ householdId }: { householdId: string }) {
  const [cle, setCle] = useState(0)
  const { trajets } = useTrajetsReguliers(householdId, cle)
  const [edition, setEdition] = useState<Ligne | 'nouveau' | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const recharger = useCallback(() => {
    setEdition(null)
    setCle((k) => k + 1)
  }, [])

  // Lien « Modifier mes trajets » depuis la grille (/foyer#mes-trajets) :
  // la section se charge après la page, on y descend une fois prête.
  useEffect(() => {
    if (window.location.hash !== '#mes-trajets') return
    const t = window.setTimeout(
      () =>
        document
          .getElementById('mes-trajets')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
      300,
    )
    return () => window.clearTimeout(t)
  }, [])

  async function supprimer(id: string) {
    setErreur(null)
    const { error } = await supabase.from('regular_trips').delete().eq('id', id)
    if (error) return setErreur(messageErreur(error))
    recharger()
  }

  return (
    <section
      id="mes-trajets"
      aria-labelledby="mes-trajets-titre"
      className="rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4"
    >
      <h2
        id="mes-trajets-titre"
        className="flex items-center gap-2 font-bold text-[var(--forest)]"
      >
        <RouteIcon aria-hidden className="h-4 w-4" />
        Mes trajets réguliers
        <span className="text-xs font-normal text-gray-500">facultatif</span>
      </h2>
      <p className="mt-1 text-sm text-gray-600">
        Vos trajets à vous, sans enfant : travail, courses, votre sport. Si une
        famille d’un cercle cherche quelqu’un sur votre chemin, on vous le
        signale. Visibles par votre foyer seulement, jamais par les autres
        parents.
      </p>

      {trajets.length > 0 && (
        <ul className="mt-3 space-y-2">
          {trajets.map((t) =>
            edition !== 'nouveau' && edition?.id === t.id ? (
              <li key={t.id}>
                <Formulaire
                  householdId={householdId}
                  initial={t}
                  onFini={recharger}
                />
              </li>
            ) : (
              <li
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2"
                style={{ border: '2px dashed #4a7fc1', background: '#eaf1fb' }}
              >
                <div className="min-w-0 text-sm text-[#244b7a]">
                  <p className="font-semibold">{t.label}</p>
                  <p>
                    {resumeJours(t.weekdays)} · {t.depart_time.slice(0, 5)} ·
                    vers {t.to_place_label ?? t.to_zone} · {t.seats} place
                    {t.seats > 1 ? 's' : ''}
                    {t.only_week_of ? ' · cette semaine seulement' : ''}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEdition(t)}
                    className="btn-ghost px-3 py-1 text-sm"
                  >
                    Modifier
                  </button>
                  <button
                    type="button"
                    onClick={() => void supprimer(t.id)}
                    className="px-2 py-1 text-sm text-gray-600 underline"
                  >
                    Retirer
                  </button>
                </div>
              </li>
            ),
          )}
        </ul>
      )}

      {edition === 'nouveau' ? (
        <Formulaire
          householdId={householdId}
          initial={null}
          onFini={recharger}
        />
      ) : (
        <button
          type="button"
          onClick={() => setEdition('nouveau')}
          className="mt-3 btn-ghost px-3.5 py-1.5 text-sm"
        >
          Ajouter un trajet régulier
        </button>
      )}
      {erreur && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {erreur}
        </p>
      )}
    </section>
  )
}
