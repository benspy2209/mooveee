// Invitation à un hub reçue par lien (WhatsApp, SMS, email).
//
// Le lien partagé est `<origine>/rejoindre?code=ABC123`. Il ne donne
// aucun accès par lui-même : il transporte seulement le code d'adhésion
// déjà affiché dans l'écran Hubs. La personne doit se connecter, accepter
// le Pacte de Hub, puis être validée par un responsable du hub avant de
// voir quoi que ce soit (arbitrage du porteur, 20/10/2026).
//
// Le code est mémorisé ici parce que le parcours de connexion recharge la
// page : le lien magique revient sur l'origine, pas sur /rejoindre. Il est
// gardé dans localStorage, avec une péremption courte, et effacé dès que
// la demande est envoyée. Aucune donnée personnelle : un code de hub
// public, le même que celui qu'on lit à voix haute dans une cour d'école.

const STORAGE_KEY = 'mooveee:hub-invitation'
const MAX_AGE_MS = 2 * 60 * 60 * 1000

// Même alphabet que generateJoinCode côté hubs : 3 lettres sans I/L/O,
// puis 3 chiffres sans 0/1. On valide le format pour ne pas garder
// n'importe quel paramètre d'URL.
const CODE_PATTERN = /^[ABCDEFGHJKMNPQRSTUVWXYZ]{3}[23456789]{3}$/

// Jeton d'un lien de partage de demande (0038) : 32 caractères
// hexadécimaux aléatoires, sans aucune donnée personnelle. Il sert
// seulement à mesurer qui a fait venir qui ; il n'ouvre aucun accès.
const LIEN_PATTERN = /^[0-9a-f]{32}$/

export interface PendingInvitation {
  code: string
  receivedAt: number
  lien?: string
}

export function normalizeShareToken(raw: string | undefined): string | null {
  if (!raw) return null
  const lien = raw.trim().toLowerCase()
  return LIEN_PATTERN.test(lien) ? lien : null
}

export function normalizeJoinCode(raw: string): string | null {
  const code = raw.trim().toUpperCase()
  return CODE_PATTERN.test(code) ? code : null
}

export function rememberInvitation(code: string, lien?: string): void {
  const valid = normalizeJoinCode(code)
  if (!valid) return
  const jeton = normalizeShareToken(lien)
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        code: valid,
        receivedAt: Date.now(),
        ...(jeton ? { lien: jeton } : {}),
      }),
    )
  } catch {
    // Navigation privée, stockage refusé : l'invitation ne survivra pas au
    // rechargement. La personne peut toujours saisir le code à la main.
  }
}

export function readInvitation(): PendingInvitation | null {
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
  if (!raw) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    forgetInvitation()
    return null
  }

  if (typeof parsed !== 'object' || parsed === null) {
    forgetInvitation()
    return null
  }
  const { code, receivedAt, lien } = parsed as Record<string, unknown>
  if (typeof code !== 'string' || typeof receivedAt !== 'number') {
    forgetInvitation()
    return null
  }
  const valid = normalizeJoinCode(code)
  if (!valid || Date.now() - receivedAt > MAX_AGE_MS) {
    forgetInvitation()
    return null
  }
  const jeton = normalizeShareToken(typeof lien === 'string' ? lien : undefined)
  return jeton
    ? { code: valid, receivedAt, lien: jeton }
    : { code: valid, receivedAt }
}

export function forgetInvitation(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Rien à faire : au pire le code périme tout seul.
  }
}

export function invitationLink(
  code: string,
  origin: string,
  lien?: string,
): string {
  const base = `${origin}/rejoindre?code=${encodeURIComponent(code)}`
  return lien ? `${base}&l=${encodeURIComponent(lien)}` : base
}

// Message de la boucle d'invitation (note de Stéphane, 18/12) : le besoin
// en une phrase, sans prénom, âge ni adresse de l'enfant. « Domicile »
// n'est jamais écrit : on dit « à la maison ».
export function shareRequestMessage(opts: {
  hubName: string
  direction: 'aller' | 'retour'
  lieu: string | null
  jour: string
  heure: string
  link: string
}): string {
  const lieu = opts.lieu ? `« ${opts.lieu} »` : 'son activité'
  const trajet =
    opts.direction === 'aller'
      ? `emmener mon enfant à ${lieu}`
      : `ramener mon enfant de ${lieu} à la maison`
  return (
    `Je cherche quelqu'un pour ${trajet} ${opts.jour} vers ${opts.heure}. ` +
    `Si tu fais ce trajet, rejoins « ${opts.hubName} » sur Mooveee pour ` +
    `me répondre : ${opts.link}`
  )
}

// Message prêt à partager. `wa.me` ouvre WhatsApp sur mobile comme sur
// ordinateur, sans compte professionnel ni interface de programmation ;
// le même texte sert pour un SMS ou un email.
export function invitationMessage(hubName: string, link: string): string {
  return (
    `Bonjour, je t'invite à rejoindre « ${hubName} » sur Mooveee, ` +
    `pour partager les trajets des enfants entre familles : ${link}`
  )
}

export function whatsappShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`
}
