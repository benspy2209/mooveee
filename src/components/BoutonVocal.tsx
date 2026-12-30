import { useEffect, useState } from 'react'
import { Mic } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/lib/auth'
import { messageErreur } from '@/lib/erreurs'

// Lot 4 (étape 2) : « Dites-le à voix haute ». La dictée n'existe pas
// encore : le bouton dit « Bientôt » et propose de devenir testeur
// (0054). Aucun son n'est enregistré ni envoyé nulle part.

export function BoutonVocal({
  variante = 'icone',
}: {
  variante?: 'grand' | 'icone' | 'entete'
}) {
  const { user } = useAuth()
  const [ouvert, setOuvert] = useState(false)
  const [inscrit, setInscrit] = useState<boolean | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    if (!ouvert || !user || inscrit !== null) return
    void supabase
      .from('users')
      .select('testeur_vocal_at')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data }) => setInscrit(Boolean(data?.testeur_vocal_at)))
  }, [ouvert, user, inscrit])

  async function basculer(actif: boolean) {
    setErreur(null)
    const { error } = await supabase.rpc('inscrire_testeur_vocal', {
      p_actif: actif,
    })
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setInscrit(actif)
  }

  return (
    <>
      {variante === 'entete' ? (
        // Maquette de navigation du 28/12 : en grand dans l'en-tête vert,
        // avec « Bientôt » pendant le pilote.
        <button
          type="button"
          onClick={() => setOuvert(true)}
          className="flex w-full items-center gap-3 rounded-2xl bg-white/15 px-4 py-3 text-left text-white ring-1 ring-white/30"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[var(--forest)]">
            <Mic aria-hidden className="h-6 w-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-bold">
              Dites-le à voix haute
            </span>
            <span className="block text-xs opacity-90">
              « Il me faut quelqu’un pour Zoé mercredi au tennis »
            </span>
          </span>
          <span className="shrink-0 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[var(--forest)]">
            Bientôt
          </span>
        </button>
      ) : variante === 'grand' ? (
        <button
          type="button"
          onClick={() => setOuvert(true)}
          className="flex w-full items-center justify-center gap-2 rounded-3xl border-[1.5px] border-dashed border-[var(--bordure)] bg-white/60 px-4 py-3 text-base font-semibold text-[var(--forest)]"
        >
          <Mic aria-hidden className="h-5 w-5" />
          Dites-le à voix haute
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOuvert(true)}
          aria-label="Dites-le à voix haute"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--menthe)] text-[var(--forest)]"
        >
          <Mic aria-hidden className="h-5 w-5" />
        </button>
      )}
      {ouvert && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
          onClick={() => setOuvert(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Dites-le à voix haute"
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-[var(--creme)] p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--turquoise-deep)]">
              Bientôt
            </p>
            <h2 className="mt-1 text-xl font-bold text-[var(--forest)]">
              Dites-le à voix haute
            </h2>
            <p className="mt-2 text-sm text-gray-700">
              Bientôt, vous pourrez dire « Il me faut un trajet pour mardi 17 h
              » et Mooveee préparera la demande. Ce n’est pas encore disponible.
            </p>
            {inscrit ? (
              <p className="mt-4 rounded-2xl bg-[var(--menthe)] px-3 py-2 text-sm text-[var(--forest)]">
                Vous êtes inscrit comme testeur : nous vous préviendrons.{' '}
                <button
                  type="button"
                  onClick={() => void basculer(false)}
                  className="underline"
                >
                  Me retirer
                </button>
              </p>
            ) : (
              <button
                type="button"
                disabled={inscrit === null}
                onClick={() => void basculer(true)}
                className="mt-4 block w-full btn-lagoon px-4 py-3 text-base font-semibold"
              >
                Devenir testeur
              </button>
            )}
            {erreur && <p className="mt-2 text-sm text-red-700">{erreur}</p>}
            <button
              type="button"
              onClick={() => setOuvert(false)}
              className="mt-3 block w-full btn-ghost px-4 py-2 text-sm"
            >
              Fermer
            </button>
          </div>
        </div>
      )}
    </>
  )
}
