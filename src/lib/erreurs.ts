// Messages d'erreur montrés aux parents (document unique de Stéphane,
// étape 1 : « Aucun message technique n'apparaît »).
//
// Les fonctions SQL de Mooveee lèvent leurs refus en français (code
// P0001) : ils passent tels quels. Tout le reste (doublon, droits,
// contrainte, réseau, message anglais de PostgREST) devient une phrase
// simple. Un message inconnu n'est jamais montré brut.

export interface ErreurBrute {
  message?: string | null
  code?: string | null
}

const GENERAL = 'L’action n’a pas abouti. Réessayez dans un instant.'

// Une phrase écrite par nous : accents ou apostrophe typographique, et
// aucun vocabulaire technique anglais.
function estFrancais(message: string): boolean {
  return (
    /[éèêàâùûçôîœ’]/i.test(message) &&
    !/\b(violates|duplicate|constraint|relation|column|permission denied|null value|syntax)\b/i.test(
      message,
    )
  )
}

// « Cercle de confiance » remplace « hub » à l'écran (document unique) :
// certains refus de la base emploient encore l'ancien mot.
function texteCercle(message: string): string {
  return message
    .replace(/Pacte de Hub/g, 'Pacte du cercle')
    .replace(/\bHubs\b/g, 'Cercles')
    .replace(/\bHub\b/g, 'Cercle')
    .replace(/\bhubs\b/g, 'cercles')
    .replace(/\bhub\b/g, 'cercle')
}

export function messageErreur(
  erreur: ErreurBrute | string | null | undefined,
): string {
  if (!erreur) return GENERAL
  const brut = typeof erreur === 'string' ? { message: erreur } : erreur
  const message = (brut.message ?? '').trim()
  const code = brut.code ?? ''
  const m = message.toLowerCase()

  if (code === 'P0001' && message !== '') return texteCercle(message)
  if (code === '23505' || m.includes('duplicate key'))
    return 'C’est déjà enregistré : rien de plus à faire.'
  if (
    code === '42501' ||
    m.includes('row-level security') ||
    m.includes('permission denied')
  )
    return 'Cette action ne vous est pas permise. Si vous pensez que c’est une erreur, rechargez la page.'
  if (code === '23514' || m.includes('check constraint'))
    return 'Une information ne convient pas. Vérifiez le formulaire et réessayez.'
  if (code === '23503' || m.includes('foreign key'))
    return 'Cet élément n’existe plus. Rechargez la page.'
  if (code === '23502' || m.includes('null value'))
    return 'Une information obligatoire manque. Vérifiez le formulaire.'
  if (code === 'PGRST116' || m.includes('0 rows'))
    return 'Introuvable : cet élément a peut-être été retiré. Rechargez la page.'
  if (m.includes('jwt') || m.includes('session'))
    return 'Votre session a expiré. Reconnectez-vous.'
  if (
    m.includes('failed to fetch') ||
    m.includes('network') ||
    m.includes('load failed') ||
    m.includes('fetch')
  )
    return 'Pas de connexion au serveur. Vérifiez votre réseau et réessayez.'
  if (m.includes('payload too large') || m.includes('exceeded the maximum'))
    return 'Ce fichier est trop lourd.'
  if (message !== '' && estFrancais(message)) return texteCercle(message)
  return GENERAL
}
