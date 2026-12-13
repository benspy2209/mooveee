import { Navigate, createFileRoute, useSearch } from '@tanstack/react-router'
import { useAuth } from '@/lib/auth'
import { rememberFoyerInvitation } from '@/lib/invitation-foyer'

export const Route = createFileRoute('/invitation-foyer')({
  validateSearch: (search: Record<string, unknown>) => ({
    t: typeof search.t === 'string' ? search.t : '',
  }),
  component: InvitationFoyerPage,
})

// Atterrissage du lien d'invitation au foyer. Comme /rejoindre : on
// mémorise le jeton et on envoie la personne au bon endroit. L'acceptation
// elle-même se fait dans « Mon foyer », par un geste explicite.
// Route publique : sans connexion, le jeton ne révèle rien (0032).
function InvitationFoyerPage() {
  const { t } = useSearch({ from: '/invitation-foyer' })
  const { session, loading } = useAuth()

  // Mémorisé pendant le rendu, pas dans un effet : <Navigate> (enfant)
  // déclenche sa navigation dans son propre effet, qui passe avant celui
  // du parent. L'écriture est idempotente.
  if (t && typeof window !== 'undefined') rememberFoyerInvitation(t)

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-gray-500">Chargement…</p>
      </div>
    )
  }

  return <Navigate to={session ? '/foyer' : '/login'} />
}
