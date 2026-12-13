// Invitation de l'autre adulte du foyer (migration 0032, planche 3).
//
// Le lien partagé est `<origine>/invitation-foyer?t=<jeton>`. Le jeton
// seul ne donne rien : la base vérifie que la personne connectée est
// bien l'adresse invitée, puis c'est elle qui accepte. Le jeton est
// mémorisé le temps de la connexion (le lien magique recharge la page),
// comme le code de hub dans lib/invitation.ts.

const STORAGE_KEY = 'mooveee:foyer-invitation'
const MAX_AGE_MS = 2 * 60 * 60 * 1000
const TOKEN_PATTERN = /^[a-z0-9]{12,64}$/

export function normalizeFoyerToken(raw: string): string | null {
  const t = raw.trim().toLowerCase()
  return TOKEN_PATTERN.test(t) ? t : null
}

export function rememberFoyerInvitation(token: string): void {
  const valid = normalizeFoyerToken(token)
  if (!valid) return
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ token: valid, receivedAt: Date.now() }),
    )
  } catch {
    // Stockage refusé : la personne pourra rouvrir le lien après connexion.
  }
}

export function readFoyerInvitation(): string | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { token?: unknown; receivedAt?: unknown }
    if (
      typeof parsed.token !== 'string' ||
      typeof parsed.receivedAt !== 'number' ||
      Date.now() - parsed.receivedAt > MAX_AGE_MS
    ) {
      forgetFoyerInvitation()
      return null
    }
    return normalizeFoyerToken(parsed.token)
  } catch {
    forgetFoyerInvitation()
    return null
  }
}

export function forgetFoyerInvitation(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Rien à faire : le jeton périme tout seul.
  }
}

export function foyerInvitationLink(token: string, origin: string): string {
  return `${origin}/invitation-foyer?t=${encodeURIComponent(token)}`
}

export function foyerInvitationMessage(
  householdName: string,
  link: string,
): string {
  return (
    `Bonjour, je t'invite à rejoindre notre foyer « ${householdName} » sur ` +
    `Mooveee pour organiser ensemble les trajets des enfants. Connecte-toi ` +
    `avec cette adresse e-mail puis ouvre ce lien (valable 7 jours) : ${link}`
  )
}
