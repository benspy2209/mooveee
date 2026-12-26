// Diagnostic de l'état des notifications sur l'appareil (lot 0). Logique
// pure, sans navigateur ni Supabase, testée dans push.test.ts.

export type EtatPush =
  | 'non_supporte' // navigateur sans Web Push
  | 'iphone_a_installer' // iPhone : il faut d'abord ajouter Mooveee à l'écran d'accueil
  | 'refuse' // le parent a bloqué les notifications dans les réglages
  | 'inactif'
  | 'actif'

export function diagnostiquer(env: {
  userAgent: string
  standalone: boolean
  pushSupporte: boolean
  permission: 'default' | 'granted' | 'denied' | null
  abonne: boolean
}): EtatPush {
  const ios =
    /iPhone|iPad|iPod/.test(env.userAgent) ||
    (/Macintosh/.test(env.userAgent) && /Mobile/.test(env.userAgent))
  // Sur iPhone, Safari n'expose le push qu'à l'application ajoutée à
  // l'écran d'accueil (iOS 16.4 et plus).
  if (ios && !env.standalone) return 'iphone_a_installer'
  if (!env.pushSupporte || env.permission === null) return 'non_supporte'
  if (env.permission === 'denied') return 'refuse'
  if (env.permission === 'granted' && env.abonne) return 'actif'
  return 'inactif'
}
