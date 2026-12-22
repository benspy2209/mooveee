// Messages d'erreur de Supabase Auth, renvoyés en anglais, traduits pour
// l'écran de connexion (retour de Stéphane, 22/12 : « Token has expired
// or is invalid » affiché tel quel). Un message inconnu n'est jamais
// montré brut : il prend une formulation générale.
export function traduireErreurAuth(message: string): string {
  const m = message.toLowerCase()
  if (m.includes('expired') || (m.includes('invalid') && m.includes('token'))) {
    return 'Ce code est incorrect ou a expiré. Vérifiez-le, ou demandez un nouveau code.'
  }
  if (
    m.includes('rate limit') ||
    m.includes('security purposes') ||
    m.includes('too many')
  ) {
    return 'Trop de demandes en peu de temps. Patientez une minute avant de demander un nouveau code.'
  }
  if (m.includes('email') && (m.includes('invalid') || m.includes('format'))) {
    return 'Cette adresse e-mail n’est pas valide.'
  }
  if (m.includes('signups not allowed') || m.includes('signup')) {
    return 'Les inscriptions sont fermées pour le moment.'
  }
  if (m.includes('fetch') || m.includes('network')) {
    return 'Connexion au serveur impossible. Vérifiez votre connexion internet et réessayez.'
  }
  return 'La connexion n’a pas abouti. Réessayez dans un instant.'
}
