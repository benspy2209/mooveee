import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { messageErreur } from '@/lib/erreurs'
import type { FrequenceSuggestion } from '@/lib/aide-chemin'

// Retour du 30/12, E3 : « Sur votre chemin cette semaine » sur l'accueil,
// au plus une suggestion par jour, par semaine, ou jamais (user_prompts,
// 0077, une ligne par parent, lue et écrite par lui seul).
export async function lirePrompts(userId: string) {
  const { data } = await supabase
    .from('user_prompts')
    .select(
      'suggestion_frequency, suggestion_last_at, invite_last_at, invite_never',
    )
    .eq('user_id', userId)
    .maybeSingle()
  return {
    frequence: (data?.suggestion_frequency ?? 'semaine') as FrequenceSuggestion,
    suggestionLe: data?.suggestion_last_at
      ? new Date(data.suggestion_last_at)
      : null,
    invitationLe: data?.invite_last_at ? new Date(data.invite_last_at) : null,
    invitationJamais: data?.invite_never ?? false,
  }
}

export async function ecrirePrompts(
  userId: string,
  patch: {
    suggestion_frequency?: FrequenceSuggestion
    suggestion_last_at?: string
    invite_last_at?: string
    invite_never?: boolean
  },
) {
  return supabase
    .from('user_prompts')
    .upsert(
      { user_id: userId, ...patch, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' },
    )
}

const OPTIONS: Array<{ valeur: FrequenceSuggestion; titre: string }> = [
  { valeur: 'jour', titre: 'Au plus une par jour' },
  { valeur: 'semaine', titre: 'Au plus une par semaine' },
  { valeur: 'jamais', titre: 'Jamais' },
]

export function FrequenceSuggestions() {
  const [userId, setUserId] = useState<string | null>(null)
  const [frequence, setFrequence] = useState<FrequenceSuggestion | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    void supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return
      setUserId(data.user.id)
      setFrequence((await lirePrompts(data.user.id)).frequence)
    })
  }, [])

  async function changer(valeur: FrequenceSuggestion) {
    if (!userId) return
    setErreur(null)
    const { error } = await ecrirePrompts(userId, {
      suggestion_frequency: valeur,
    })
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setFrequence(valeur)
  }

  if (frequence === null) return null

  return (
    <div className="mt-4 border-t border-[var(--bordure)] pt-3">
      <p className="font-semibold text-[var(--forest)]">
        Suggestions « Sur votre chemin »
      </p>
      <p className="text-gray-600">
        Quand une famille du cercle cherche quelqu’un sur un de vos trajets.
      </p>
      <div className="mt-2 space-y-1.5">
        {OPTIONS.map((o) => (
          <label
            key={o.valeur}
            className="flex items-center gap-3 text-gray-700"
          >
            <input
              type="radio"
              name="frequence-suggestions"
              checked={frequence === o.valeur}
              onChange={() => void changer(o.valeur)}
              className="h-4 w-4 accent-[var(--forest)]"
            />
            {o.titre}
          </label>
        ))}
      </div>
      {erreur && <p className="mt-1 text-red-700">{erreur}</p>}
    </div>
  )
}
