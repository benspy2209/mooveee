// Lot 15 (étape 2) : cercle de chemin, version simple.
// - usePistesChemin : trajets publiés des cercles du foyer et des cercles
//   reliés qui passent près (path_hub_candidates, 0063), jugés par
//   evaluerPiste (écart horaire, détour, temps en plus), triés.
// - RelierCercles : un responsable propose de relier son cercle à un
//   autre (par son code) ; le responsable de l'autre cercle accepte.
import { useEffect, useState } from 'react'
import { Link2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { messageErreur } from '@/lib/erreurs'
import { evaluerPiste, trierPistes } from '@/lib/chemin'
import type { Piste } from '@/lib/chemin'
import type { Database } from '@/types/database'

type Candidat =
  Database['public']['Functions']['path_hub_candidates']['Returns'][number]

export interface PisteChemin {
  candidat: Candidat
  piste: Piste
}

function point(lat: number | null, lng: number | null) {
  return lat == null || lng == null
    ? null
    : { lat: Number(lat), lng: Number(lng) }
}

export function usePistesChemin(
  tripId: string | null,
  besoinHeure: string | null,
) {
  const [pistes, setPistes] = useState<Array<PisteChemin>>([])
  useEffect(() => {
    if (!tripId || !besoinHeure) {
      setPistes([])
      return
    }
    let actif = true
    void supabase
      .rpc('path_hub_candidates', { p_trip: tripId })
      .then(({ data }) => {
        if (!actif) return
        const liste = (data ?? []).map((c) => ({
          candidat: c,
          piste: evaluerPiste(
            {
              depart: point(c.besoin_depart_lat, c.besoin_depart_lng),
              arrivee: point(c.besoin_arrivee_lat, c.besoin_arrivee_lng),
              heure: besoinHeure,
            },
            {
              depart: point(c.offre_depart_lat, c.offre_depart_lng),
              arrivee: point(c.offre_arrivee_lat, c.offre_arrivee_lng),
              heure: c.scheduled_at,
            },
            {
              ecartMaxMin: c.ecart_max_min,
              detourMaxMin: c.detour_max_min,
              tempsEnPlusMaxMin: c.temps_en_plus_max_min,
            },
          ),
        }))
        setPistes(trierPistes(liste))
      })
    return () => {
      actif = false
    }
  }, [tripId, besoinHeure])
  return pistes
}

const CARTE =
  'rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 text-sm text-[var(--forest)]'

interface Lien {
  relation_id: string
  other_hub_name: string
  sens: string
  statut: string
}

export function RelierCercles({ hubId }: { hubId: string }) {
  const [liens, setLiens] = useState<Array<Lien>>([])
  const [code, setCode] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [cle, setCle] = useState(0)

  useEffect(() => {
    void supabase
      .rpc('hub_links_for_admin', { p_hub: hubId })
      .then(({ data }) => setLiens(data ?? []))
  }, [hubId, cle])

  async function proposer() {
    setErreur(null)
    setMessage(null)
    const { error } = await supabase.rpc('propose_hub_link', {
      p_from: hubId,
      p_join_code: code,
    })
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setCode('')
    setMessage('Proposition envoyée au responsable de l’autre cercle.')
    setCle((c) => c + 1)
  }

  async function accepter(id: string) {
    setErreur(null)
    const { error } = await supabase.rpc('accept_hub_link', { p_relation: id })
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setCle((c) => c + 1)
  }

  return (
    <section className={CARTE}>
      <h3 className="flex items-center gap-2 font-bold">
        <Link2 aria-hidden className="h-5 w-5" />
        Relier un autre cercle
      </h3>
      <p className="mt-1 text-gray-700">
        Deux cercles reliés voient les trajets publiés l’un de l’autre quand ils
        passent sur le chemin. Les responsables des deux cercles doivent être
        d’accord.
      </p>
      <div className="mt-3 flex gap-2">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Code de l’autre cercle"
          className="w-full field-lagoon px-3 py-2 text-sm"
        />
        <button
          type="button"
          disabled={code.trim().length < 4}
          onClick={() => void proposer()}
          className="btn-lagoon shrink-0 px-4 py-2 text-sm font-semibold"
        >
          Proposer
        </button>
      </div>
      {liens.length > 0 && (
        <ul className="mt-3 space-y-2">
          {liens.map((l) => (
            <li
              key={l.relation_id}
              className="flex items-center justify-between rounded-xl bg-[var(--menthe)] px-3 py-2"
            >
              <span>
                {l.other_hub_name}
                {' · '}
                {l.statut === 'active'
                  ? 'relié'
                  : l.sens === 'propose'
                    ? 'en attente de l’autre responsable'
                    : 'vous propose de relier les cercles'}
              </span>
              {l.statut !== 'active' && l.sens === 'recu' && (
                <button
                  type="button"
                  onClick={() => void accepter(l.relation_id)}
                  className="btn-lagoon px-3 py-1 text-xs font-semibold"
                >
                  Accepter
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {erreur && <p className="mt-2 text-red-700">{erreur}</p>}
      {message && <p className="mt-2 text-gray-700">{message}</p>}
    </section>
  )
}
