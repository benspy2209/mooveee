// Retour du 30/12, A1 + D2 + D4 : les réponses à une demande, là où le
// parent les attend (fiche du trajet et « J'ai besoin d'un trajet »).
// Chaque réponse a son macaron : le pourcentage mesure le TRAJET (heure,
// détour estimé, retour), jamais la personne. La confiance se montre en
// faits vérifiés, sans note. Rien n'est confirmé sans le parent (interdit 4).
import { useCallback, useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { messageErreur } from '@/lib/erreurs'
import { PHRASE_MACARON, calculerMacaron } from '@/lib/macaron'
import type { Macaron } from '@/lib/macaron'
import { FicheEchange } from '@/components/FicheEchange'
import { AnneauMacaron } from '@/components/Macaron'

export interface ReponseDetail {
  offer_id: string
  driver_first_name: string | null
  hub_name: string | null
  status: string
  created_at: string
  detour_min: number | null
  retour_demande: boolean
  retour_aussi: boolean
  car_complete: boolean
  deja_ensemble: boolean
}

export function AnneauMacaronReponse({ macaron }: { macaron: Macaron }) {
  return (
    <AnneauMacaron pct={macaron.pct} couleur={macaron.couleur} taille={64} />
  )
}

export function macaronDeReponse(r: ReponseDetail): Macaron {
  // La réponse est faite pour l'heure demandée : écart horaire nul.
  return calculerMacaron({
    ecartHoraireMin: 0,
    detourMin: r.detour_min,
    placesOk: true,
    retourDemande: r.retour_demande,
    retourCouvert: r.retour_aussi,
  })
}

export function ReponsesBesoin({
  tripId,
  heureRdv,
  direction,
  onAccepte,
}: {
  tripId: string
  heureRdv: string
  direction: 'aller' | 'retour'
  onAccepte: (driverTripId: string | null) => void
}) {
  const [reponses, setReponses] = useState<Array<ReponseDetail>>([])
  const [charge, setCharge] = useState(false)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const lire = useCallback(async () => {
    const { data, error } = await supabase.rpc('need_offers_detail', {
      p_trip: tripId,
    })
    if (error) setErreur(messageErreur(error))
    setReponses((data ?? []).filter((r) => r.status === 'propose'))
    setCharge(true)
  }, [tripId])

  useEffect(() => {
    void lire()
  }, [lire])

  async function accepter(offerId: string) {
    setOccupe(true)
    setErreur(null)
    const { data, error } = await supabase.rpc('accept_need_offer', {
      p_offer: offerId,
    })
    setOccupe(false)
    if (error) {
      // Pas d'état optimiste : on relit la base.
      setErreur(messageErreur(error))
      void lire()
      return
    }
    onAccepte(typeof data === 'string' ? data : null)
  }

  if (!charge) return null
  if (reponses.length === 0) return null

  return (
    <section className="space-y-3" aria-label="Réponses à votre demande">
      <p className="font-bold text-gray-900">
        {reponses.length} réponse{reponses.length > 1 ? 's' : ''} · à accepter
      </p>
      {erreur && (
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
          {erreur}
        </p>
      )}
      {reponses.map((r) => {
        const m = macaronDeReponse(r)
        const nom = r.driver_first_name ?? 'Une famille'
        const faits = [
          r.hub_name ? `Même cercle : ${r.hub_name}` : null,
          r.hub_name ? 'Membre validé par le responsable du cercle' : null,
          r.car_complete ? 'Fiche voiture complète' : null,
          r.deja_ensemble
            ? 'Vous avez déjà fait des trajets ensemble'
            : 'Première fois ensemble',
        ].filter((f): f is string => Boolean(f))
        return (
          <div key={r.offer_id} className="space-y-3 rounded-3xl bg-white p-4">
            <div className="flex items-center gap-3">
              <AnneauMacaronReponse macaron={m} />
              <div className="min-w-0">
                <p className="text-lg font-bold text-gray-900">{nom}</p>
                {r.hub_name && (
                  <p className="text-sm text-gray-600">Cercle {r.hub_name}</p>
                )}
              </div>
            </div>
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-gray-600">Au rendez-vous</dt>
                <dd className="font-semibold">à {heureRdv}, comme demandé</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-gray-600">Détour pour {nom}</dt>
                <dd className="font-semibold">
                  {r.detour_min == null
                    ? 'pas encore estimé'
                    : `environ +${r.detour_min} min`}
                </dd>
              </div>
              {r.retour_demande && (
                <div className="flex justify-between gap-3">
                  <dt className="text-gray-600">
                    {direction === 'aller' ? 'Retour' : 'Aller'}
                  </dt>
                  <dd className="font-semibold">
                    {r.retour_aussi ? 'aussi' : 'pas cette fois'}
                  </dd>
                </div>
              )}
            </dl>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-gray-500">
                Confiance : des faits, pas une note
              </p>
              <ul className="mt-1 flex flex-wrap gap-1.5">
                {faits.map((f) => (
                  <li
                    key={f}
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--menthe)] px-2.5 py-1 text-xs font-semibold text-[var(--forest)]"
                  >
                    <Check aria-hidden className="h-3 w-3" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
            <FicheEchange offerId={r.offer_id} avec={r.driver_first_name} />
            <button
              type="button"
              disabled={occupe}
              onClick={() => void accepter(r.offer_id)}
              className="w-full btn-lagoon px-4 py-3 font-semibold"
            >
              Accepter {r.driver_first_name ?? ''}
            </button>
          </div>
        )
      })}
      <p className="text-xs text-gray-600">
        {PHRASE_MACARON} Rien n’est confirmé sans vous.
      </p>
    </section>
  )
}
