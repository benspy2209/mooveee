import { useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { emitNotificationsSeen } from '@/lib/notifications'

// Boîte de notifications (moteur : migration 0031). Planche 74 : on
// distingue « nouvelle » et « vue » ; une notification vue ne vaut
// jamais accord et ne libère aucune place. L'envoi par e-mail n'est pas
// encore branché : ce qui est affiché ici n'est parti nulle part ailleurs.

interface Notification {
  id: string
  kind: string
  title: string
  body: string
  created_at: string
  seen_at: string | null
  trip_id: string | null
  request_id: string | null
}

// Où mène une notification : le dossier de la demande, la fiche du
// trajet, sinon la liste.
function Destination({ n }: { n: Notification }) {
  const classe = 'font-medium text-teal-800 underline'
  if (n.request_id && n.kind !== 'trajet_bientot') {
    return (
      <Link to="/demande/$id" params={{ id: n.request_id }} className={classe}>
        Voir
      </Link>
    )
  }
  if (n.trip_id) {
    return (
      <Link to="/trajet/$id" params={{ id: n.trip_id }} className={classe}>
        Voir le trajet
      </Link>
    )
  }
  return (
    <Link to="/demandes" className={classe}>
      Voir
    </Link>
  )
}

export const Route = createFileRoute('/_authed/notifications')({
  component: NotificationsPage,
})

function NotificationsPage() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [items, setItems] = useState<Array<Notification>>([])

  const load = useCallback(async () => {
    if (!userId) return
    const { data, error: loadError } = await supabase
      .from('notifications')
      .select('id, kind, title, body, created_at, seen_at, trip_id, request_id')
      .order('created_at', { ascending: false })
      .limit(50)
    if (loadError) {
      setError(loadError.message)
      setLoading(false)
      return
    }
    setItems(data)
    setLoading(false)

    // Ouvrir la boîte vaut lecture des nouvelles. L'affichage garde leur
    // marque « Nouveau » jusqu'au prochain passage, pour qu'on voie ce
    // qui vient d'arriver.
    const nouvelles = data.filter((n) => !n.seen_at).map((n) => n.id)
    if (nouvelles.length > 0) {
      const { error: seenError } = await supabase.rpc(
        'mark_notifications_seen',
        { p_ids: nouvelles },
      )
      if (!seenError) emitNotificationsSeen()
    }
  }, [userId])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <main className="min-h-screen px-4 py-8">
      <div className="mx-auto w-full max-w-lg">
        <div className="island-shell rounded-3xl p-8">
          <h1 className="display-title text-2xl font-semibold">
            Notifications
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            Ce qui s’est passé sur vos trajets et vos demandes. Une notification
            informe : elle ne réserve ni ne confirme rien.
          </p>

          {loading ? (
            <p className="mt-6 text-sm text-gray-500">Chargement…</p>
          ) : error ? (
            <p className="mt-6 rounded-md bg-red-50 p-3 text-sm text-red-800">
              Une erreur est survenue : {error}
            </p>
          ) : items.length === 0 ? (
            <p className="mt-6 text-sm text-gray-500">
              Rien pour le moment. Vous serez prévenu ici quand une famille
              demande une place sur vos trajets, quand on répond à vos demandes,
              et la veille de chaque trajet.
            </p>
          ) : (
            <ul className="mt-5 divide-y divide-gray-100">
              {items.map((n) => (
                <li key={n.id} className="py-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-semibold text-gray-900">
                      {n.title}
                    </p>
                    {!n.seen_at && (
                      <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-800">
                        Nouveau
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-gray-700">{n.body}</p>
                  <div className="mt-1 flex items-center justify-between gap-3 text-xs text-gray-500">
                    <span>
                      {new Date(n.created_at).toLocaleString('fr-BE', {
                        timeZone: 'Europe/Brussels',
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <Destination n={n} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </main>
  )
}
