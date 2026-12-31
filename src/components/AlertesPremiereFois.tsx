import { useEffect, useState } from 'react'
import { BellRing, Mail } from 'lucide-react'
import { activerPush, lireEtatPush } from '@/lib/push'
import { supabase } from '@/lib/supabase'
import { EtapesIphone } from '@/components/AlertesTelephone'
import type { EtatPush } from '@/lib/push'

// Retour du 30/12, A8 : à la première connexion sur un appareil, un écran
// simple « Recevoir les alertes ? » AVANT la demande du téléphone. Si le
// téléphone ne peut pas (ou refuse), l'alerte par e-mail est proposée,
// cochée par défaut. Une seule fois par appareil (mémoire locale) ; le
// réglage reste ensuite sous la cloche et dans Mon foyer.

const CLE = 'mooveee.alertes.proposees'

function dejaProposees(): boolean {
  try {
    return window.localStorage.getItem(CLE) === '1'
  } catch {
    return true
  }
}

function marquer() {
  try {
    window.localStorage.setItem(CLE, '1')
  } catch {
    // Stockage refusé : au pire, l'écran reviendra.
  }
}

export function AlertesPremiereFois() {
  const [etat, setEtat] = useState<EtatPush | null>(null)
  const [ouvert, setOuvert] = useState(false)
  const [email, setEmail] = useState(true)
  const [enCours, setEnCours] = useState(false)
  const [apres, setApres] = useState<EtatPush | null>(null)

  useEffect(() => {
    if (dejaProposees()) return
    void lireEtatPush()
      .then((e) => {
        setEtat(e)
        // Déjà actives sur ce téléphone : rien à demander.
        if (e === 'actif') marquer()
        else setOuvert(true)
      })
      .catch(() => {
        setEtat('non_supporte')
        setOuvert(true)
      })
  }, [])

  if (!ouvert || etat === null) return null

  async function activerEmail() {
    await supabase.rpc('changer_alertes_email', { p_actif: true })
  }

  function fermer() {
    marquer()
    setOuvert(false)
  }

  async function oui() {
    setEnCours(true)
    let resultat: EtatPush
    try {
      resultat = await activerPush()
    } catch {
      resultat = 'refuse'
    }
    setEnCours(false)
    if (resultat === 'actif') {
      fermer()
      return
    }
    // Le téléphone a refusé : on propose l'e-mail, coché par défaut.
    setApres(resultat)
  }

  async function continuerAvecEmail() {
    setEnCours(true)
    if (email) await activerEmail()
    setEnCours(false)
    fermer()
  }

  const telephonePossible = etat === 'inactif' && apres === null
  const etatAffiche = apres ?? etat

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-4 pb-24 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Recevoir les alertes ?"
    >
      <div className="w-full max-w-md rounded-3xl bg-[var(--creme)] p-5 text-[var(--forest)] shadow-xl">
        <h2 className="flex items-center gap-2 display-title text-2xl">
          <BellRing aria-hidden className="h-6 w-6" />
          Recevoir les alertes ?
        </h2>
        <p className="mt-2 text-sm text-gray-700">
          Mooveee vous prévient quand une famille cherche quelqu’un, quand
          quelqu’un peut conduire votre enfant, ou quand un trajet change. Même
          quand l’application est fermée.
        </p>

        {telephonePossible ? (
          <>
            <button
              type="button"
              disabled={enCours}
              onClick={() => void oui()}
              className="mt-4 w-full btn-lagoon px-4 py-3.5 text-base font-semibold"
            >
              {enCours ? 'Un instant…' : 'Oui, me prévenir sur ce téléphone'}
            </button>
            <p className="mt-2 text-xs text-gray-600">
              Le téléphone va vous demander l’autorisation : touchez « Autoriser
              ».
            </p>
          </>
        ) : (
          <>
            {etatAffiche === 'iphone_a_installer' && (
              <div className="mt-3 text-sm">
                <EtapesIphone />
              </div>
            )}
            {etatAffiche === 'refuse' && (
              <p className="mt-3 text-sm text-gray-700">
                Les alertes sont bloquées sur ce téléphone. Vous pourrez les
                autoriser plus tard dans ses réglages.
              </p>
            )}
            {etatAffiche === 'non_supporte' && (
              <p className="mt-3 text-sm text-gray-700">
                Ce navigateur ne reçoit pas d’alertes. Sur Android, ouvrez
                Mooveee dans Chrome ; sur iPhone, ajoutez-le à l’écran
                d’accueil.
              </p>
            )}
            <label className="mt-4 flex items-start gap-3 rounded-2xl bg-white p-3 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={email}
                onChange={(e) => setEmail(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[var(--forest)]"
              />
              <span>
                <span className="flex items-center gap-1.5 font-semibold text-[var(--forest)]">
                  <Mail aria-hidden className="h-4 w-4" />
                  Recevoir les alertes importantes par e-mail
                </span>
                Jamais de prénom d’enfant ni d’adresse dans un e-mail.
              </span>
            </label>
            <button
              type="button"
              disabled={enCours}
              onClick={() => void continuerAvecEmail()}
              className="mt-4 w-full btn-lagoon px-4 py-3 text-base font-semibold"
            >
              Continuer
            </button>
          </>
        )}

        <button
          type="button"
          onClick={fermer}
          className="mt-3 w-full text-center text-sm text-gray-600 underline"
        >
          Plus tard
        </button>
      </div>
    </div>
  )
}
