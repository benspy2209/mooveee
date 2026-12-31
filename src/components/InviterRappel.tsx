import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { UserPlus } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { rappelInvitationPermis } from '@/lib/aide-chemin'
import { ecrirePrompts, lirePrompts } from '@/components/FrequenceSuggestions'

// Retour du 30/12, G5 : proposer d'inviter aux bons moments (fin du
// démarrage, après un trajet réussi, activité dans un lieu sans cercle…).
// Jamais bloquant : toujours « Plus tard » ; au plus un rappel par
// semaine ; plus rien après « Ne plus proposer » (user_prompts, 0077).
// Le bouton permanent « Inviter des parents » de Mes cercles ne passe pas
// par ici : il reste toujours là.
export function InviterRappel({
  texte,
  cercleId,
}: {
  texte: string
  cercleId?: string
}) {
  const [userId, setUserId] = useState<string | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    void supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return
      setUserId(data.user.id)
      const p = await lirePrompts(data.user.id)
      setVisible(
        rappelInvitationPermis(p.invitationJamais, p.invitationLe, new Date()),
      )
    })
  }, [])

  if (!visible || !userId) return null

  function noter(patch: { invite_never?: boolean }) {
    setVisible(false)
    if (!userId) return
    void ecrirePrompts(userId, {
      invite_last_at: new Date().toISOString(),
      ...patch,
    })
  }

  return (
    <section className="rounded-2xl border-[1.5px] border-[var(--turquoise)] bg-[var(--menthe)] p-4 text-sm text-[var(--forest)]">
      <p className="flex items-start gap-2 font-semibold">
        <UserPlus aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
        {texte}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Link
          to="/inviter"
          search={{ cercle: cercleId }}
          onClick={() => noter({})}
          className="btn-lagoon px-3.5 py-1.5 text-sm font-semibold no-underline"
        >
          Inviter des parents
        </Link>
        <button
          type="button"
          onClick={() => noter({})}
          className="btn-ghost px-3.5 py-1.5 text-sm"
        >
          Plus tard
        </button>
        <button
          type="button"
          onClick={() => noter({ invite_never: true })}
          className="px-2 py-1.5 text-xs text-gray-600 underline"
        >
          Ne plus proposer
        </button>
      </div>
    </section>
  )
}
