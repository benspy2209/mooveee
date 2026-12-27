import { supabase } from '@/lib/supabase'

// Document unique (C) : l'invitation montre le nom du cercle et le trajet
// demandé, plus le code. hub_for_join_code reste réservé aux connectés ;
// share_link_preview est lisible sans compte avec le jeton du lien (0052).

export interface ApercuInvitation {
  cercle: string | null
  trajet: string | null
}

export function libelleTrajetDemande(
  direction: 'aller' | 'retour',
  scheduledAt: string,
  lieu: string | null,
): string {
  const quand = new Date(scheduledAt).toLocaleString('fr-BE', {
    timeZone: 'Europe/Brussels',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  })
  const sens =
    direction === 'aller'
      ? `Aller${lieu ? ` vers ${lieu}` : ''}`
      : `Retour${lieu ? ` depuis ${lieu}` : ''}`
  return `${sens}, ${quand}`
}

export async function lireApercuInvitation(
  code: string,
  lien: string | undefined,
): Promise<ApercuInvitation> {
  const [hub, partage] = await Promise.all([
    supabase.rpc('hub_for_join_code', { p_code: code }),
    lien
      ? supabase.rpc('share_link_preview', { p_token: lien })
      : Promise.resolve(null),
  ])
  const ligne = partage?.data?.[0] ?? null
  return {
    cercle: ligne?.hub_name ?? hub.data?.[0]?.name ?? null,
    trajet:
      ligne?.direction && ligne.scheduled_at
        ? libelleTrajetDemande(ligne.direction, ligne.scheduled_at, ligne.lieu)
        : null,
  }
}
