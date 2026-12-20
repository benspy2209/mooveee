// Planche 87 : réglages d'affichage. Préférence de confort propre à cet
// appareil (localStorage), jamais une donnée envoyée au serveur. Si le
// stockage est refusé, l'application s'affiche normalement.

export interface ReglagesAffichage {
  grandTexte: boolean
  contraste: boolean
  sansAnimation: boolean
}

const CLE = 'mooveee:affichage'
const ATTRIBUTS: Record<keyof ReglagesAffichage, string> = {
  grandTexte: 'data-grand-texte',
  contraste: 'data-contraste',
  sansAnimation: 'data-sans-animation',
}

export const REGLAGES_PAR_DEFAUT: ReglagesAffichage = {
  grandTexte: false,
  contraste: false,
  sansAnimation: false,
}

export function lireReglages(): ReglagesAffichage {
  try {
    const brut = window.localStorage.getItem(CLE)
    if (!brut) return REGLAGES_PAR_DEFAUT
    const r = JSON.parse(brut) as Partial<ReglagesAffichage>
    return {
      grandTexte: r.grandTexte === true,
      contraste: r.contraste === true,
      sansAnimation: r.sansAnimation === true,
    }
  } catch {
    return REGLAGES_PAR_DEFAUT
  }
}

export function appliquerReglages(r: ReglagesAffichage): void {
  const html = document.documentElement
  for (const cle of Object.keys(ATTRIBUTS) as Array<keyof ReglagesAffichage>) {
    if (r[cle]) html.setAttribute(ATTRIBUTS[cle], '')
    else html.removeAttribute(ATTRIBUTS[cle])
  }
}

export function enregistrerReglages(r: ReglagesAffichage): void {
  appliquerReglages(r)
  try {
    window.localStorage.setItem(CLE, JSON.stringify(r))
  } catch {
    // Stockage refusé : le réglage vaut jusqu'au prochain chargement.
  }
}
