import { supabase } from '@/lib/supabase'

// Compteur de notifications non vues pour la cloche de l'en-tête.
// head + count : aucune donnée transférée, seulement un nombre.
export async function countUnseenNotifications(): Promise<number> {
  const { count } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .is('seen_at', null)
  return count ?? 0
}

// La page Notifications prévient la cloche quand elle a tout marqué vu.
const EVENT = 'mooveee:notifications-seen'

export function emitNotificationsSeen(): void {
  window.dispatchEvent(new Event(EVENT))
}

export function onNotificationsSeen(handler: () => void): () => void {
  window.addEventListener(EVENT, handler)
  return () => window.removeEventListener(EVENT, handler)
}
