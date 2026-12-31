import { useEffect, useState } from 'react'
import { BellRing, Mail, Share, SquarePlus } from 'lucide-react'
import { activerPush, desactiverPush, lireEtatPush } from '@/lib/push'
import type { EtatPush } from '@/lib/push'
import { messageErreur } from '@/lib/erreurs'
import { supabase } from '@/lib/supabase'

// Lot 0 (étape 2) : recevoir les notifications sur ce téléphone. Un
// réglage par appareil, choisi par le parent, retirable d'un geste. Sur
// iPhone, il faut d'abord ajouter Mooveee à l'écran d'accueil : on le
// montre pas à pas plutôt qu'un bouton qui ne marcherait pas.
export function AlertesTelephone() {
  const [etat, setEtat] = useState<EtatPush | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    void lireEtatPush()
      .then(setEtat)
      .catch(() => setEtat('non_supporte'))
  }, [])

  async function agir(fn: () => Promise<EtatPush>) {
    setErreur(null)
    setEnCours(true)
    try {
      setEtat(await fn())
    } catch (e) {
      setErreur(
        e instanceof Error
          ? messageErreur(e)
          : 'Impossible de régler les alertes sur ce téléphone.',
      )
    } finally {
      setEnCours(false)
    }
  }

  if (etat === null) return null

  return (
    <section className="rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 text-sm text-[var(--forest)]">
      <h2 className="flex items-center gap-2 font-bold">
        <BellRing aria-hidden className="h-5 w-5" />
        Alertes sur ce téléphone
      </h2>

      {etat === 'actif' && (
        <>
          <p className="mt-1 text-gray-700">
            Activées : vous êtes prévenu même quand Mooveee est fermé.
          </p>
          <button
            type="button"
            disabled={enCours}
            onClick={() => void agir(desactiverPush)}
            className="mt-3 btn-ghost px-3.5 py-2 text-sm"
          >
            Ne plus recevoir d’alertes ici
          </button>
        </>
      )}

      {etat === 'inactif' && (
        <>
          <p className="mt-1 text-gray-700">
            Soyez prévenu d’une demande, d’une réponse ou d’un changement, même
            quand Mooveee est fermé.
          </p>
          <button
            type="button"
            disabled={enCours}
            onClick={() => void agir(activerPush)}
            className="mt-3 btn-lagoon w-full px-4 py-3 text-base font-semibold"
          >
            {enCours ? 'Activation…' : 'Activer les alertes'}
          </button>
        </>
      )}

      {etat === 'iphone_a_installer' && <EtapesIphone />}

      {etat === 'refuse' && (
        <p className="mt-1 text-gray-700">
          Les alertes sont bloquées pour Mooveee sur ce téléphone. Pour les
          autoriser : réglages du téléphone, puis Notifications, puis Mooveee
          (ou réglages du navigateur pour ce site).
        </p>
      )}

      {etat === 'non_supporte' && (
        <p className="mt-1 text-gray-700">
          Ce navigateur ne reçoit pas d’alertes. Sur Android, ouvrez Mooveee
          dans Chrome ; sur iPhone, ajoutez-le à l’écran d’accueil. En
          attendant, cochez les alertes par e-mail ci-dessous : vos
          notifications restent aussi visibles sous la cloche.
        </p>
      )}

      {erreur && <p className="mt-2 text-red-700">{erreur}</p>}

      <AlertesEmail />
    </section>
  )
}

// Paquet 1 (0051) : les alertes importantes (demande reçue, place réservée
// ou annulée, trajet annulé, conducteur manquant, proposition à valider)
// peuvent partir aussi par e-mail. Depuis 0067 (retours du 27/12,
// planche 10), c'est le parent qui les active, pour lui seul : désactivées
// par défaut. Le réglage est dans Mon foyer et sous la cloche.
export function AlertesEmail({ enCarte = false }: { enCarte?: boolean }) {
  const [actif, setActif] = useState<boolean | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    void supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return
      const { data: profil } = await supabase
        .from('users')
        .select('alertes_email')
        .eq('id', data.user.id)
        .maybeSingle()
      setActif(profil?.alertes_email ?? false)
    })
  }, [])

  async function changer(valeur: boolean) {
    setErreur(null)
    const { error } = await supabase.rpc('changer_alertes_email', {
      p_actif: valeur,
    })
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setActif(valeur)
  }

  if (actif === null) return null

  return (
    <label
      className={
        enCarte
          ? 'flex items-start gap-3 rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 text-sm text-gray-700'
          : 'mt-4 flex items-start gap-3 border-t border-[var(--bordure)] pt-3 text-gray-700'
      }
    >
      <input
        type="checkbox"
        checked={actif}
        onChange={(e) => void changer(e.target.checked)}
        className="mt-1 h-4 w-4 accent-[var(--forest)]"
      />
      <span>
        <span className="flex items-center gap-1.5 font-semibold text-[var(--forest)]">
          <Mail aria-hidden className="h-4 w-4" />
          Recevoir aussi les alertes importantes par e-mail
        </span>
        Une demande de place, une réservation, une annulation ou un trajet sans
        conducteur. Jamais de prénom d’enfant ni d’adresse dans un e-mail.
        {erreur && <span className="mt-1 block text-red-700">{erreur}</span>}
      </span>
    </label>
  )
}

// Sur iPhone, Safari n'expose le Web Push qu'à l'application ajoutée à
// l'écran d'accueil (iOS 16.4 et plus) : on le montre pas à pas.
export function EtapesIphone() {
  return (
    <>
      <p className="mt-1 text-gray-700">
        Sur iPhone, les alertes marchent une fois Mooveee ajouté à l’écran
        d’accueil :
      </p>
      <ol className="mt-2 space-y-2 text-gray-700">
        <li className="flex items-start gap-2">
          <span className="font-bold">1.</span>
          <span>
            Dans Safari, touchez{' '}
            <Share aria-label="Partager" className="inline h-4 w-4" /> en bas de
            l’écran.
          </span>
        </li>
        <li className="flex items-start gap-2">
          <span className="font-bold">2.</span>
          <span>
            Choisissez <SquarePlus aria-hidden className="inline h-4 w-4" /> «
            Sur l’écran d’accueil », puis « Ajouter ».
          </span>
        </li>
        <li className="flex items-start gap-2">
          <span className="font-bold">3.</span>
          <span>
            Ouvrez Mooveee depuis sa nouvelle icône et activez les alertes.
          </span>
        </li>
      </ol>
    </>
  )
}

// Retour du 30/12, A8 : une ligne d'état claire dans les réglages.
export function EtatAlertes() {
  const [etat, setEtat] = useState<EtatPush | null>(null)
  const [email, setEmail] = useState<boolean | null>(null)

  useEffect(() => {
    void lireEtatPush()
      .then(setEtat)
      .catch(() => setEtat('non_supporte'))
    void supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return
      const { data: profil } = await supabase
        .from('users')
        .select('alertes_email')
        .eq('id', data.user.id)
        .maybeSingle()
      setEmail(profil?.alertes_email ?? false)
    })
  }, [])

  if (etat === null) return null
  const actif = etat === 'actif'
  return (
    <p className="flex items-center gap-2 text-sm">
      <span
        aria-hidden
        className={`h-2.5 w-2.5 rounded-full ${actif ? 'bg-[#1d8a4c]' : 'bg-[#e08a1e]'}`}
      />
      <span>
        <span className="font-semibold">
          Alertes : {actif ? 'activées' : 'pas activées'} sur ce téléphone
        </span>
        {email !== null && (
          <span className="text-gray-600">
            {' '}
            · e-mail {email ? 'activé' : 'pas activé'}
          </span>
        )}
      </span>
    </p>
  )
}
