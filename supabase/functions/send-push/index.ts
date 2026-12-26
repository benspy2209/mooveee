// send-push — envoie une notification Mooveee sur les téléphones abonnés
// (lot 0 de l'étape 2, migration 0050).
//
// Appelée par le trigger notifications_push (pg_net) avec
// { notification_id }. Déployée avec verify_jwt = false : pg_net n'a pas
// de jeton. Il n'y a pas de secret partagé, et ce n'est pas nécessaire :
// - la fonction n'envoie que le titre et le texte d'une notification qui
//   existe déjà en base (personne ne peut lui faire écrire autre chose) ;
// - seulement aux appareils de son destinataire ;
// - seulement si elle a moins de 10 minutes et n'a jamais été poussée
//   (push_sent_at posé AVANT l'envoi, par un update conditionnel : un
//   second appel ne renvoie rien).
// L'appeler à la main ne fait donc, au pire, qu'avancer de quelques
// secondes un envoi qui allait avoir lieu.
//
// Le contenu est chiffré pour l'appareil (RFC 8291) : le service de push
// d'Apple, Google ou Mozilla ne le lit pas. Aucune donnée vers un service
// d'IA. Secrets : VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY.

import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const FRAICHEUR_MS = 10 * 60 * 1000

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

// Où ouvrir l'application quand on touche la notification.
function lien(n: { trip_id: string | null; request_id: string | null }): string {
  if (n.request_id) return `/demande/${n.request_id}`
  if (n.trip_id) return `/trajet/${n.trip_id}`
  return '/notifications'
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée.' }, 405)

  let id = ''
  try {
    const body = await req.json()
    id = typeof body?.notification_id === 'string' ? body.notification_id : ''
  } catch {
    return json({ error: 'Requête invalide.' }, 400)
  }
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'Requête invalide.' }, 400)

  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY')
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY')
  if (!publicKey || !privateKey) {
    console.log(JSON.stringify({ evenement: 'push_non_configure' }))
    return json({ envoyes: 0 })
  }
  webpush.setVapidDetails('https://www.mooveee.app', publicKey, privateKey)

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } },
  )

  // Réservation de l'envoi : une seule fois, et seulement si récente.
  const limite = new Date(Date.now() - FRAICHEUR_MS).toISOString()
  const { data: notif } = await admin
    .from('notifications')
    .update({ push_sent_at: new Date().toISOString() })
    .eq('id', id)
    .is('push_sent_at', null)
    .gt('created_at', limite)
    .select('id, user_id, title, body, trip_id, request_id')
    .maybeSingle()
  if (!notif) return json({ envoyes: 0 })

  const { data: appareils, error: erreurAppareils } = await admin
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('user_id', notif.user_id)
  if (erreurAppareils) {
    console.log(JSON.stringify({ evenement: 'push_lecture_appareils', code: erreurAppareils.code }))
  }

  const charge = JSON.stringify({
    title: notif.title,
    body: notif.body,
    url: lien(notif),
    tag: notif.id,
  })

  let envoyes = 0
  for (const a of appareils ?? []) {
    try {
      await webpush.sendNotification(
        { endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } },
        charge,
        { TTL: 24 * 3600, urgency: 'high' },
      )
      envoyes++
      await admin
        .from('push_subscriptions')
        .update({ last_success_at: new Date().toISOString() })
        .eq('id', a.id)
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode
      // 404 / 410 : l'appareil s'est désabonné ou a été réinitialisé.
      if (code === 404 || code === 410) {
        await admin.from('push_subscriptions').delete().eq('id', a.id)
      }
      console.log(JSON.stringify({ evenement: 'push_echec', code: code ?? null }))
    }
  }
  return json({ envoyes })
})
