// Navigation (complément du 25/12, tests du 26/12, planches V5 01-02) :
// l'accueil est le point central. Quatre onglets, une flèche retour sur
// tous les écrans sauf l'accueil, et l'app installée qui revient à
// l'accueil quand on la rouvre après une longue absence. Pur : testé.

export type Onglet = 'accueil' | 'calendrier' | 'cercles' | 'foyer'

/**
 * Onglet allumé pour un écran. Demandes et Notifications partent de
 * l'accueil (pastille, cloche), une demande de place aussi ; une fiche
 * de trajet part du calendrier ; Mooves, enfants, activités sont
 * rangés dans Mon foyer.
 */
export function ongletActif(pathname: string): Onglet | null {
  if (
    pathname === '/accueil' ||
    pathname === '/demandes' ||
    pathname.startsWith('/demande/') ||
    pathname === '/notifications'
  ) {
    return 'accueil'
  }
  if (pathname === '/semaine' || pathname.startsWith('/trajet/')) {
    return 'calendrier'
  }
  if (pathname === '/hubs') {
    return 'cercles'
  }
  if (
    pathname === '/foyer' ||
    pathname === '/equilibre' ||
    pathname === '/enfants' ||
    pathname === '/activites'
  ) {
    return 'foyer'
  }
  return null
}

/** La flèche retour : partout sauf l'accueil et le tout premier profil. */
export function afficherFlecheRetour(pathname: string): boolean {
  return pathname !== '/accueil' && pathname !== '/bienvenue'
}

// Au-delà, rouvrir l'app installée ramène à l'accueil. En dessous, un
// aller-retour vers WhatsApp ou un appel ne fait pas perdre l'écran
// (ni un formulaire en cours).
export const DELAI_RETOUR_ACCUEIL_MS = 30 * 60_000

export function doitRevenirAccueil({
  standalone,
  pathname,
  absenceMs,
}: {
  standalone: boolean
  pathname: string
  absenceMs: number
}): boolean {
  return (
    standalone &&
    pathname !== '/accueil' &&
    absenceMs >= DELAI_RETOUR_ACCUEIL_MS
  )
}
