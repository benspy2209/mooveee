import { useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { supabase } from '@/lib/supabase'
import { messageErreur } from '@/lib/erreurs'

// Lot 5 (étape 2) : réserver en un appui sur l'offre du conducteur.
// Appui 1 « Réserver », appui 2 (facultatif) le dépôt, appui 3
// « Confirmer ». Sous 1,35 m, le rehausseur est demandé d'office et la
// base refuse toute réservation sans lui (0055).

interface Offre {
  pickup_label: string
  pickup_at: string
  boosters: number
}

type Mode = 'adulte' | 'lieu' | 'seul'

function heure(iso: string): string {
  return new Date(iso).toLocaleTimeString('fr-BE', {
    timeZone: 'Europe/Brussels',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function useOffre(tripId: string | null): Offre | null {
  const [offre, setOffre] = useState<Offre | null>(null)
  useEffect(() => {
    if (!tripId) return
    let annule = false
    void supabase
      .rpc('trip_offer_preview', { p_trip: tripId })
      .then(({ data }) => {
        if (!annule) setOffre(data?.[0] ?? null)
      })
    return () => {
      annule = true
    }
  }, [tripId])
  return offre
}

export function ReservationDirecte({
  tripId,
  offre,
  destination,
  direction,
  enfants,
}: {
  tripId: string
  offre: Offre
  destination: string | null
  direction: 'aller' | 'retour' | null
  enfants: Array<{ id: string; first_name: string }>
}) {
  const navigate = useNavigate()
  const [ouvert, setOuvert] = useState(false)
  const [enfant, setEnfant] = useState(enfants[0]?.id ?? '')
  const [petit, setPetit] = useState<Record<string, boolean>>({})
  const [mode, setMode] = useState<Mode>(
    direction === 'aller' ? 'lieu' : 'adulte',
  )
  const [lieu, setLieu] = useState(
    direction === 'aller' && destination ? destination : '',
  )
  const [adulte, setAdulte] = useState('')
  const [siege, setSiege] = useState<
    'fourni_par_conducteur' | 'fourni_par_famille' | ''
  >('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    if (!ouvert || enfants.length === 0) return
    void supabase
      .from('children')
      .select('id, booster_seat')
      .in(
        'id',
        enfants.map((e) => e.id),
      )
      .then(({ data }) => {
        setPetit(
          Object.fromEntries((data ?? []).map((c) => [c.id, c.booster_seat])),
        )
      })
  }, [ouvert, enfants])

  const besoinRehausseur = petit[enfant] === true

  async function reserver() {
    setErreur(null)
    if (besoinRehausseur && siege === '') {
      setErreur(
        'Moins de 1,35 m : indiquez qui fournit le rehausseur avant de réserver.',
      )
      return
    }
    setEnvoi(true)
    const { data, error } = await supabase.rpc('book_trip_offer', {
      p_trip: tripId,
      p_child: enfant,
      p_dropoff_mode: mode,
      p_dropoff_label: lieu,
      p_receiver_name: mode === 'seul' ? '' : adulte,
      p_booster: besoinRehausseur ? siege : 'non_requis',
    })
    setEnvoi(false)
    if (error || !data) {
      setErreur(error ? messageErreur(error) : 'La réservation n’a pas abouti.')
      return
    }
    void navigate({ to: '/demande/$id', params: { id: data } })
  }

  if (!ouvert) {
    return (
      <div className="mt-3 space-y-1">
        <p className="text-sm text-gray-700">
          Offre du conducteur : prise en charge {offre.pickup_label}, à{' '}
          {heure(offre.pickup_at)}
          {offre.boosters > 0
            ? ` · ${offre.boosters} rehausseur${offre.boosters > 1 ? 's' : ''} disponible${offre.boosters > 1 ? 's' : ''}`
            : ''}
        </p>
        <button
          type="button"
          disabled={enfants.length === 0}
          onClick={() => setOuvert(true)}
          className="btn-lagoon w-full px-4 py-3 text-base font-semibold"
        >
          Réserver
        </button>
      </div>
    )
  }

  const champ = 'mt-1 w-full field-lagoon px-3 py-2 text-sm'
  return (
    <div className="mt-3 space-y-3 rounded-2xl border border-[var(--bordure)] bg-white p-4">
      {enfants.length > 1 && (
        <label className="block text-sm font-medium text-gray-700">
          Pour quel enfant ?
          <select
            value={enfant}
            onChange={(e) => setEnfant(e.target.value)}
            className={champ}
          >
            {enfants.map((e) => (
              <option key={e.id} value={e.id}>
                {e.first_name}
              </option>
            ))}
          </select>
        </label>
      )}
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium text-gray-700">
          À l’arrivée, l’enfant est…
        </legend>
        {(
          [
            ['lieu', 'Déposé à un lieu (club, école…)'],
            ['adulte', 'Remis à un adulte'],
            ['seul', 'Il rentre seul, il a la clé'],
          ] as const
        ).map(([valeur, libelle]) => (
          <label
            key={valeur}
            className="flex items-center gap-2 text-sm text-gray-700"
          >
            <input
              type="radio"
              name={`depot-${tripId}`}
              checked={mode === valeur}
              onChange={() => setMode(valeur)}
            />
            {libelle}
          </label>
        ))}
      </fieldset>
      <label className="block text-sm font-medium text-gray-700">
        Point d’arrivée
        <input
          value={lieu}
          onChange={(e) => setLieu(e.target.value)}
          placeholder="Ex. : entrée du club"
          className={champ}
        />
      </label>
      {mode === 'adulte' && (
        <label className="block text-sm font-medium text-gray-700">
          Adulte qui reçoit l’enfant
          <input
            value={adulte}
            onChange={(e) => setAdulte(e.target.value)}
            placeholder="Prénom et nom"
            className={champ}
          />
        </label>
      )}
      {besoinRehausseur && (
        <fieldset className="space-y-1.5 rounded-xl bg-amber-50 p-3">
          <legend className="text-sm font-medium text-amber-900">
            Moins de 1,35 m : qui fournit le rehausseur ?
          </legend>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name={`siege-${tripId}`}
              checked={siege === 'fourni_par_famille'}
              onChange={() => setSiege('fourni_par_famille')}
            />
            Nous le donnons au conducteur
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name={`siege-${tripId}`}
              disabled={offre.boosters < 1}
              checked={siege === 'fourni_par_conducteur'}
              onChange={() => setSiege('fourni_par_conducteur')}
            />
            Le conducteur en a un
            {offre.boosters < 1 && ' (aucun disponible)'}
          </label>
        </fieldset>
      )}
      {erreur && <p className="text-sm text-red-700">{erreur}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={envoi}
          onClick={() => void reserver()}
          className="btn-lagoon flex-1 px-4 py-3 text-base font-semibold"
        >
          {envoi ? 'Réservation…' : 'Confirmer la réservation'}
        </button>
        <button
          type="button"
          onClick={() => setOuvert(false)}
          className="btn-ghost px-4 py-3 text-sm"
        >
          Annuler
        </button>
      </div>
    </div>
  )
}
