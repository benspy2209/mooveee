import { useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { emitNotificationsSeen } from '@/lib/notifications'
import { Bell, CarFront, Inbox } from 'lucide-react'
import { Illustration, LigneCarte, TitreEcran } from '@/components/ui-mooveee'
import { messageErreur } from '@/lib/erreurs'
import { AlertesTelephone } from '@/components/AlertesTelephone'

// Boîte de notifications (moteur : migration 0031). Planche 74 : on
// distingue « nouvelle » et « vue » ; une notification vue ne vaut
// jamais accord et ne libère aucune place. Lot 0 : chaque notification
// part aussi sur les téléphones où le parent a activé les alertes (0050).
// L'envoi par e-mail n'est pas encore branché (Brevo).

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

// Où mène une notification : le dossier de la demande, la page des hubs
// (adhésion, 0041), la fiche du trajet, sinon la liste.
function Destination({ n }: { n: Notification }) {
  const classe = 'font-bold text-[var(--turquoise-deep)] underline'
  if (n.request_id && n.kind !== 'trajet_bientot') {
    return (
      <Link to="/demande/$id" params={{ id: n.request_id }} className={classe}>
        Voir
      </Link>
    )
  }
  // Retour du 30/12 : une famille du cercle cherche quelqu'un (ou relance)
  // mène aux demandes sur mon chemin.
  if (n.kind === 'besoin_cercle') {
    return (
      <Link to="/aider" className={classe}>
        Voir les demandes
      </Link>
    )
  }
  if (n.kind === 'conducteur_manquant') {
    return (
      <Link to="/semaine" className={classe}>
        Trouver un conducteur
      </Link>
    )
  }
  if (n.kind.startsWith('adhesion_hub')) {
    return (
      <Link to="/hubs" className={classe}>
        Voir le cercle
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
      setError(messageErreur(loadError))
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
    <main className="min-h-screen px-4 py-6">
      <div className="mx-auto w-full max-w-lg space-y-4">
        <TitreEcran
          titre="Notifications"
          sousTitre="Ce qui s’est passé sur vos trajets et vos demandes."
        />

        <AlertesTelephone />

        {loading ? (
          <p className="text-sm text-gray-500">Chargement…</p>
        ) : error ? (
          <p className="rounded-2xl bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        ) : items.length === 0 ? (
          <>
            <p className="text-sm text-gray-500">
              Rien pour le moment. Vous serez prévenu ici quand une famille
              demande une place sur vos trajets, quand on répond à vos demandes,
              et la veille de chaque trajet.
            </p>
            <Illustration icone={Bell} teinte="lavande" />
          </>
        ) : (
          <ul className="space-y-3">
            {items.map((n) => (
              <li key={n.id}>
                <LigneCarte
                  icone={n.trip_id ? CarFront : n.request_id ? Inbox : Bell}
                  teinte={n.seen_at ? 'creme' : 'menthe'}
                  actif={!n.seen_at}
                  titre={
                    <>
                      {/* Tests du 25/12 : l'étiquette au-dessus du titre,
                          pour que le texte garde toute la largeur. */}
                      {!n.seen_at && (
                        <span className="mb-1 block w-fit rounded-full bg-[var(--forest)] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
                          Nouveau
                        </span>
                      )}
                      {n.title}
                    </>
                  }
                  sousTitre={
                    <>
                      {n.body}
                      <span className="mt-1 flex items-center justify-between gap-3 text-xs text-gray-500">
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
                      </span>
                    </>
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  )
}
