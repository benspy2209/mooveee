import { useEffect, useState } from 'react'
import { Bell } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { supabase } from '@/lib/supabase'
import { messageErreur } from '@/lib/erreurs'
import { EtatAlertes } from '@/components/AlertesTelephone'
import { FrequenceSuggestions } from '@/components/FrequenceSuggestions'

// Lot 7 (étape 2) : deux niveaux de notifications. Les alertes de
// sécurité (désistement, retard, absence, incident) passent toujours,
// quel que soit le réglage : c'est la base qui le garantit (0057).

type Niveau = 'essentiel' | 'tout'

export function NiveauNotifications() {
  const [niveau, setNiveau] = useState<Niveau | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    void supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return
      const { data: profil } = await supabase
        .from('users')
        .select('niveau_notifications')
        .eq('id', data.user.id)
        .maybeSingle()
      setNiveau(profil?.niveau_notifications === 'tout' ? 'tout' : 'essentiel')
    })
  }, [])

  async function changer(valeur: Niveau) {
    setErreur(null)
    const { error } = await supabase.rpc('changer_niveau_notifications', {
      p_niveau: valeur,
    })
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setNiveau(valeur)
  }

  if (niveau === null) return null

  const options: Array<{ valeur: Niveau; titre: string; texte: string }> = [
    {
      valeur: 'essentiel',
      titre: 'L’essentiel',
      texte: 'Trajet réservé, enfant déposé, et tout problème.',
    },
    {
      valeur: 'tout',
      titre: 'Tout suivre',
      texte: 'En plus, chaque étape du trajet.',
    },
  ]

  return (
    <fieldset className="rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 text-sm text-[var(--forest)]">
      <legend className="flex items-center gap-2 px-1 font-bold">
        <Bell aria-hidden className="h-5 w-5" />
        Notifications
      </legend>
      {/* Retour du 30/12, A8 : l'état des alertes, en clair. */}
      <div className="mb-3 space-y-1 rounded-xl bg-white/70 p-2.5">
        <EtatAlertes />
        <Link
          to="/notifications"
          className="text-sm font-semibold text-[var(--forest)] underline"
        >
          Régler les alertes de ce téléphone
        </Link>
      </div>
      <div className="space-y-2">
        {options.map((o) => (
          <label
            key={o.valeur}
            className="flex items-start gap-3 text-gray-700"
          >
            <input
              type="radio"
              name="niveau-notifications"
              checked={niveau === o.valeur}
              onChange={() => void changer(o.valeur)}
              className="mt-1 h-4 w-4 accent-[var(--forest)]"
            />
            <span>
              <span className="block font-semibold text-[var(--forest)]">
                {o.titre}
              </span>
              {o.texte}
            </span>
          </label>
        ))}
      </div>
      <p className="mt-3 text-gray-600">
        Les alertes de sécurité arrivent toujours : désistement, retard annoncé,
        enfant absent, incident.
      </p>
      {erreur && <p className="mt-1 text-red-700">{erreur}</p>}
      <FrequenceSuggestions />
    </fieldset>
  )
}

export function SuivreEnDirect({ tripId }: { tripId: string }) {
  const [actif, setActif] = useState<boolean | null>(null)
  const [tout, setTout] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    void supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return
      const [{ data: suivi }, { data: profil }] = await Promise.all([
        supabase
          .from('trip_follows')
          .select('trip_id')
          .eq('trip_id', tripId)
          .maybeSingle(),
        supabase
          .from('users')
          .select('niveau_notifications')
          .eq('id', data.user.id)
          .maybeSingle(),
      ])
      setTout(profil?.niveau_notifications === 'tout')
      setActif(Boolean(suivi))
    })
  }, [tripId])

  async function changer(valeur: boolean) {
    setErreur(null)
    const { error } = await supabase.rpc('suivre_trajet', {
      p_trip: tripId,
      p_actif: valeur,
    })
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setActif(valeur)
  }

  // Déjà en « Tout suivre » partout : l'interrupteur n'apporte rien.
  if (actif === null || tout) return null

  return (
    <label className="flex items-start gap-3 rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 text-sm text-gray-700">
      <input
        type="checkbox"
        checked={actif}
        onChange={(e) => void changer(e.target.checked)}
        className="mt-1 h-4 w-4 accent-[var(--forest)]"
      />
      <span>
        <span className="block font-semibold text-[var(--forest)]">
          Suivre ce trajet en direct
        </span>
        Chaque étape de ce trajet seulement, par exemple le premier avec une
        nouvelle famille.
        {erreur && <span className="mt-1 block text-red-700">{erreur}</span>}
      </span>
    </label>
  )
}
