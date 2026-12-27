// Lot 16 (étape 2) : cercle de proximité.
// - ReglagesProximite (Mon foyer) : rayon personnel 1 à 10 km par pas de
//   0,5 km ; refus d'être proposé hors quartier, réciproque.
// - usePlusLoin : trajets de familles un peu plus loin (jusqu'à deux fois
//   le rayon), reliées par UN intermédiaire membre d'un cercle commun
//   (proximity_widened_trips, 0064). Toujours proposé, jamais affiché
//   sans l'accord du parent.
// - EcrireIntermediaire : un mot privé à l'intermédiaire, qui rassure
//   sans rien garantir.
import { useEffect, useState } from 'react'
import { Users } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { messageErreur } from '@/lib/erreurs'
import type { Database } from '@/types/database'

export type PlusLoin =
  Database['public']['Functions']['proximity_widened_trips']['Returns'][number]

const CARTE =
  'rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 text-sm text-[var(--forest)]'

export function usePlusLoin(tripId: string | null, actif: boolean) {
  const [liste, setListe] = useState<Array<PlusLoin>>([])
  const [charge, setCharge] = useState(false)
  useEffect(() => {
    if (!tripId || !actif) return
    let vivant = true
    void supabase
      .rpc('proximity_widened_trips', { p_trip: tripId })
      .then(({ data }) => {
        if (!vivant) return
        setListe(data ?? [])
        setCharge(true)
      })
    return () => {
      vivant = false
    }
  }, [tripId, actif])
  return { liste, charge }
}

export function lienIntermediaire(p: PlusLoin): string {
  return p.sens === 'a_invite'
    ? `Invité par ${p.intermediary_first_name}`
    : `A invité ${p.intermediary_first_name}`
}

export function EcrireIntermediaire({ p }: { p: PlusLoin }) {
  const [ouvert, setOuvert] = useState(false)
  const [texte, setTexte] = useState(`Tu connais bien ${p.driver_first_name} ?`)
  const [etat, setEtat] = useState<string | null>(null)

  async function envoyer() {
    setEtat(null)
    const { error } = await supabase.rpc('write_to_intermediary', {
      p_trip: p.id,
      p_body: texte,
    })
    setEtat(
      error
        ? messageErreur(error)
        : `Message envoyé à ${p.intermediary_first_name}.`,
    )
    if (!error) setOuvert(false)
  }

  return (
    <div className="mt-2">
      {!ouvert ? (
        <button
          type="button"
          onClick={() => setOuvert(true)}
          className="text-sm font-semibold text-[var(--lagoon-deep)] underline"
        >
          Écrire à {p.intermediary_first_name}
        </button>
      ) : (
        <div className="space-y-2">
          <textarea
            value={texte}
            maxLength={500}
            onChange={(e) => setTexte(e.target.value)}
            className="w-full field-lagoon px-3 py-2 text-sm"
            rows={2}
          />
          <button
            type="button"
            disabled={texte.trim().length === 0}
            onClick={() => void envoyer()}
            className="btn-lagoon px-4 py-2 text-sm font-semibold"
          >
            Envoyer à {p.intermediary_first_name}
          </button>
        </div>
      )}
      {etat && <p className="mt-1 text-gray-700">{etat}</p>}
    </div>
  )
}

export function ReglagesProximite({ userId }: { userId: string }) {
  const [rayon, setRayon] = useState(3)
  const [refus, setRefus] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    void supabase
      .from('users')
      .select('proximite_rayon_km, proximite_refus')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return
        setRayon(Number(data.proximite_rayon_km))
        setRefus(data.proximite_refus)
      })
  }, [userId])

  async function enregistrer(r: number, f: boolean) {
    setMessage(null)
    const { error } = await supabase.rpc('set_proximity_settings', {
      p_rayon: r,
      p_refus: f,
    })
    setMessage(error ? messageErreur(error) : 'Enregistré.')
  }

  return (
    <section className={CARTE}>
      <h3 className="flex items-center gap-2 font-bold">
        <Users aria-hidden className="h-5 w-5" />
        Autour de chez moi
      </h3>
      <label className="mt-3 block">
        Mon rayon : <strong>{rayon.toLocaleString('fr-BE')} km</strong>
        <input
          type="range"
          min={1}
          max={10}
          step={0.5}
          value={rayon}
          onChange={(e) => setRayon(Number(e.target.value))}
          onPointerUp={() => void enregistrer(rayon, refus)}
          onKeyUp={() => void enregistrer(rayon, refus)}
          className="mt-1 w-full"
        />
      </label>
      <label className="mt-3 flex items-start gap-2">
        <input
          type="checkbox"
          checked={!refus}
          onChange={(e) => {
            setRefus(!e.target.checked)
            void enregistrer(rayon, !e.target.checked)
          }}
          className="mt-1"
        />
        <span>
          Me proposer aux familles un peu plus loin, reliées par quelqu’un que
          nous connaissons tous les deux.
          <span className="block text-gray-600">
            Si vous refusez, Mooveee ne vous proposera pas non plus de familles
            hors de votre quartier.
          </span>
        </span>
      </label>
      {message && <p className="mt-2 text-gray-700">{message}</p>}
    </section>
  )
}
