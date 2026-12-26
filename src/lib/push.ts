// Lot 0 (étape 2) : recevoir les notifications Mooveee sur le téléphone,
// application fermée (Web Push). L'abonnement est un acte volontaire du
// parent, appareil par appareil, retirable à tout moment (migration 0050).
//
// Clé VAPID PUBLIQUE : elle identifie Mooveee auprès des services de push,
// elle n'a rien de secret. La clé privée vit seulement dans les secrets de
// la fonction Edge send-push.
import { supabase } from '@/lib/supabase'
import { diagnostiquer } from '@/lib/push-etat'
import type { EtatPush } from '@/lib/push-etat'

export const VAPID_PUBLIC_KEY =
  'BIK2QSNRMWhVVPFAjlEhTfbKX77DnsDWLBotlCNwPZmRelO0Z2ksluDEg885o8Yb1_cSat-ncQQlCF6b_pClrlE'

export type { EtatPush }

function cleEnOctets(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4)
  const b64 = (base64url + pad).replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(b64)
  const out = new Uint8Array(new ArrayBuffer(bin.length))
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function pushSupporte(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

export async function lireEtatPush(): Promise<EtatPush> {
  const supporte = pushSupporte()
  let abonne = false
  if (supporte) {
    const reg = await navigator.serviceWorker.getRegistration()
    abonne = Boolean(await reg?.pushManager.getSubscription())
  }
  return diagnostiquer({
    userAgent: navigator.userAgent,
    standalone:
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
    pushSupporte: supporte,
    permission: supporte ? Notification.permission : null,
    abonne,
  })
}

export async function activerPush(): Promise<EtatPush> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted')
    return permission === 'denied' ? 'refuse' : 'inactif'
  const reg =
    (await navigator.serviceWorker.getRegistration()) ??
    (await navigator.serviceWorker.register('/sw.js'))
  await navigator.serviceWorker.ready
  const abonnement =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: cleEnOctets(VAPID_PUBLIC_KEY),
    }))
  const j = abonnement.toJSON()
  const { error } = await supabase.rpc('enregistrer_appareil_push', {
    p_endpoint: abonnement.endpoint,
    p_p256dh: j.keys?.p256dh ?? '',
    p_auth: j.keys?.auth ?? '',
  })
  if (error) {
    await abonnement.unsubscribe()
    throw error
  }
  return 'actif'
}

export async function desactiverPush(): Promise<EtatPush> {
  const reg = await navigator.serviceWorker.getRegistration()
  const abonnement = await reg?.pushManager.getSubscription()
  if (abonnement) {
    await supabase
      .from('push_subscriptions')
      .delete()
      .eq('endpoint', abonnement.endpoint)
    await abonnement.unsubscribe()
  }
  return 'inactif'
}
