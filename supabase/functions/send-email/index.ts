// send-email — envoie par e-mail une alerte importante Mooveee (Brevo)
// (étape 2, paquet 1, migration 0051).
//
// Appelée par le trigger notifications_email (pg_net) avec
// { notification_id }. Déployée avec verify_jwt = false, comme send-push,
// et pour la même raison : pg_net n'a pas de jeton. Sans secret partagé,
// l'appel reste sans danger :
// - la fonction n'envoie que le titre et le texte d'une notification qui
//   existe déjà en base, à son seul destinataire ;
// - seulement si elle est en file (email_status = 'en_file'), a moins de
//   10 minutes, et une seule fois (passage à 'envoye' AVANT l'appel à
//   Brevo, par un update conditionnel) ;
// - seulement si le parent n'a pas coupé ces e-mails.
//
// Le texte d'une notification ne contient jamais de prénom d'enfant (0031) :
// rien d'enfant ne part chez Brevo. Aucun service d'IA.
// Secret : BREVO_API_KEY (posé par Ben dans Supabase, jamais dans le dépôt).

import { createClient } from 'npm:@supabase/supabase-js@2'

const FRAICHEUR_MS = 10 * 60 * 1000
const SITE = 'https://www.mooveee.app'
const EXPEDITEUR = { name: 'Mooveee', email: 'alertes@mooveee.app' }

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function lien(n: { trip_id: string | null; request_id: string | null }): string {
  if (n.request_id) return `${SITE}/demande/${n.request_id}`
  if (n.trip_id) return `${SITE}/trajet/${n.trip_id}`
  return `${SITE}/notifications`
}

function echapper(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function html(titre: string, texte: string, url: string): string {
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#fbf6ee;font-family:Poppins,Arial,sans-serif;color:#1f3d34">
<div style="max-width:520px;margin:0 auto;padding:28px 20px">
<p style="font-size:22px;font-weight:700;color:#1f5a4a;margin:0 0 20px">Mooveee</p>
<div style="background:#ffffff;border-radius:16px;padding:22px">
<p style="font-size:17px;font-weight:700;margin:0 0 8px">${echapper(titre)}</p>
<p style="font-size:15px;line-height:1.5;margin:0 0 20px">${echapper(texte)}</p>
<a href="${url}" style="display:inline-block;background:#1f5a4a;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:999px">Ouvrir Mooveee</a>
</div>
<p style="font-size:12px;color:#6b7c75;line-height:1.5;margin:18px 4px 0">Vous recevez cet e-mail parce qu'une alerte importante vous concerne dans Mooveee. Pour ne plus les recevoir : touchez la cloche dans l'application, puis décochez les alertes par e-mail.</p>
</div></body></html>`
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

  const cle = Deno.env.get('BREVO_API_KEY')
  if (!cle) {
    console.log(JSON.stringify({ evenement: 'email_non_configure' }))
    return json({ envoye: false })
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } },
  )

  // Réservation de l'envoi : une seule fois, et seulement si récente.
  const limite = new Date(Date.now() - FRAICHEUR_MS).toISOString()
  const { data: notif } = await admin
    .from('notifications')
    .update({ email_status: 'envoye', email_sent_at: new Date().toISOString() })
    .eq('id', id)
    .eq('email_status', 'en_file')
    .gt('created_at', limite)
    .select('id, user_id, kind, title, body, trip_id, request_id')
    .maybeSingle()
  if (!notif) return json({ envoye: false })

  const { data: profil } = await admin
    .from('users')
    .select('alertes_email')
    .eq('id', notif.user_id)
    .maybeSingle()
  const { data: compte } = await admin.auth.admin.getUserById(notif.user_id)
  const adresse = compte?.user?.email ?? ''
  // Lot 6 (étape 2) : une alerte de sécurité (désistement) n'est jamais
  // coupée, même si la personne a décoché les alertes par e-mail.
  const securite = notif.kind === 'desistement'
  if ((!profil?.alertes_email && !securite) || !adresse || adresse.endsWith('.test')) {
    await admin.from('notifications').update({ email_status: 'ignore' }).eq('id', notif.id)
    return json({ envoye: false })
  }

  const url = lien(notif)
  const reponse = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': cle,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender: EXPEDITEUR,
      to: [{ email: adresse }],
      subject: notif.title,
      textContent: `${notif.title}\n\n${notif.body}\n\nOuvrir Mooveee : ${url}\n\nPour ne plus recevoir ces e-mails : touchez la cloche dans l'application, puis décochez les alertes par e-mail.`,
      htmlContent: html(notif.title, notif.body, url),
      tags: ['alerte'],
    }),
  }).catch(() => null)

  if (!reponse || !reponse.ok) {
    await admin.from('notifications').update({ email_status: 'echec' }).eq('id', notif.id)
    // Motif renvoyé par Brevo : seulement le code et une cause connue.
    // Le message brut peut contenir l'adresse du destinataire : il ne va
    // jamais dans les journaux (données personnelles).
    const motif = reponse
      ? await reponse
          .json()
          .then((j) => {
            const code = typeof j?.code === 'string' ? j.code.slice(0, 40) : null
            const ip = typeof j?.message === 'string' && /unrecognised IP/i.test(j.message)
            return ip ? `${code} : adresse IP non autorisée chez Brevo` : code
          })
          .catch(() => null)
      : null
    console.log(JSON.stringify({ evenement: 'email_echec', statut: reponse?.status ?? null, motif }))
    return json({ envoye: false })
  }
  return json({ envoye: true })
})
