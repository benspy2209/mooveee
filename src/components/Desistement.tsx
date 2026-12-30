import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { supabase } from '@/lib/supabase'
import { messageErreur } from '@/lib/erreurs'

// Lot 6 (étape 2) : « Je ne peux plus ». Le conducteur se retire ; la
// famille de chaque enfant à bord reçoit une alerte de sécurité et la
// recherche d'un remplaçant repart (foyer, puis cercles). Un désistement
// n'est jamais affiché publiquement (0056).

export function BoutonJeNePeuxPlus({
  tripId,
  onFait,
  libelle = 'Je ne peux plus',
}: {
  tripId: string
  onFait: () => void
  libelle?: string
}) {
  const [ouvert, setOuvert] = useState(false)
  const [motif, setMotif] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function confirmer() {
    setErreur(null)
    setEnvoi(true)
    const { error } = await supabase.rpc('driver_withdraw', {
      p_trip: tripId,
      p_reason: motif,
    })
    setEnvoi(false)
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setOuvert(false)
    onFait()
  }

  if (!ouvert) {
    return (
      <button
        type="button"
        onClick={() => setOuvert(true)}
        className="block w-full rounded-2xl border-[1.5px] border-red-300 bg-red-50 px-4 py-3 text-base font-semibold text-red-800"
      >
        {libelle}
      </button>
    )
  }
  return (
    <div className="space-y-3 rounded-2xl border-[1.5px] border-red-300 bg-red-50 p-4">
      <p className="text-sm text-red-900">
        Les familles des enfants à bord sont prévenues tout de suite, et Mooveee
        cherche un remplaçant : votre foyer d’abord, puis les cercles. Personne
        d’autre ne le voit.
      </p>
      <label className="block text-sm font-medium text-red-900">
        Un mot pour expliquer (facultatif)
        <input
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
          placeholder="Ex. : enfant malade"
          className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
        />
      </label>
      {erreur && <p className="text-sm text-red-700">{erreur}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={envoi}
          onClick={() => void confirmer()}
          className="flex-1 rounded-2xl bg-red-700 px-4 py-3 text-base font-semibold text-white"
        >
          {envoi ? 'Envoi…' : 'Confirmer : je ne peux plus'}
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

const ETAPES: Array<{ cle: string; libelle: string }> = [
  { cle: 'foyer', libelle: 'Foyer du conducteur prévenu' },
  { cle: 'cercles', libelle: 'Recherche dans les cercles' },
  { cle: 'remplace', libelle: 'Remplaçant trouvé' },
]

export function SuiviRemplacement({ tripId }: { tripId: string }) {
  const [etat, setEtat] = useState<{ stage: string; since: string } | null>(
    null,
  )
  useEffect(() => {
    let annule = false
    void supabase
      .rpc('trip_replacement_status', { p_trip: tripId })
      .then(({ data }) => {
        if (!annule) setEtat(data?.[0] ?? null)
      })
    return () => {
      annule = true
    }
  }, [tripId])

  if (!etat || etat.stage === 'clos') return null
  const rang = ETAPES.findIndex((e) => e.cle === etat.stage)
  const trouve = etat.stage === 'remplace'
  return (
    <section
      aria-label="Recherche d’un remplaçant"
      className={`space-y-2 rounded-2xl border-[1.5px] p-4 ${
        trouve ? 'border-green-300 bg-green-50' : 'border-amber-300 bg-amber-50'
      }`}
    >
      <h2 className="text-base font-bold text-[var(--forest)]">
        {trouve
          ? 'Un remplaçant conduit ce trajet'
          : 'Le conducteur ne peut plus : recherche d’un remplaçant'}
      </h2>
      <ol className="space-y-1 text-sm">
        {ETAPES.map((e, i) => (
          <li
            key={e.cle}
            className={
              i <= rang ? 'font-semibold text-gray-900' : 'text-gray-400'
            }
          >
            {i < rang || trouve ? '✓' : i === rang ? '…' : '○'} {e.libelle}
          </li>
        ))}
      </ol>
      {!trouve && (
        <Link
          to="/hubs"
          className="block btn-lagoon px-4 py-2.5 text-center text-sm font-semibold no-underline"
        >
          Chercher une place dans mes cercles
        </Link>
      )}
    </section>
  )
}
