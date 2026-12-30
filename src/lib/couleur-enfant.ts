// Topo de Stéphane, point 3 : une seule couleur par enfant, partout.
// Choisie une fois sur la fiche de l'enfant (children.color, 0071), reprise
// par le calendrier, la liste, la grille, les cartes et Mon foyer. Tout
// écran qui colore un enfant passe par ce fichier, jamais par un index.
//
// Palette fermée, volontairement loin des couleurs d'état des trajets
// (vert, orange, rouge, gris, bleu-gris des vacances : lib/parcours) pour
// qu'une couleur d'enfant ne se lise jamais comme un état.

export const COULEURS_ENFANT = [
  'violet',
  'magenta',
  'indigo',
  'canard',
  'brun',
] as const

export type CouleurEnfant = (typeof COULEURS_ENFANT)[number]

export interface TeinteEnfant {
  libelle: string
  /** Pastille, point, bord : assez sombre pour une initiale en blanc. */
  fort: string
  /** Fond clair d'une étiquette. */
  fond: string
  /** Texte sur le fond clair. */
  texte: string
}

export const TEINTE_ENFANT: Record<CouleurEnfant, TeinteEnfant> = {
  violet: {
    libelle: 'Violet',
    fort: '#7b4fc9',
    fond: '#efe8fb',
    texte: '#4f2d8f',
  },
  magenta: {
    libelle: 'Rose',
    fort: '#c43c8e',
    fond: '#fbe6f2',
    texte: '#8a2462',
  },
  indigo: {
    libelle: 'Indigo',
    fort: '#3949ab',
    fond: '#e6e9f8',
    texte: '#26317a',
  },
  canard: {
    libelle: 'Bleu canard',
    fort: '#0e7490',
    fond: '#e0f2f7',
    texte: '#0b5366',
  },
  brun: {
    libelle: 'Brun',
    fort: '#8a5a3c',
    fond: '#f3e9e1',
    texte: '#5e3b25',
  },
}

export interface EnfantColore {
  id: string
  color?: string | null
}

export function estCouleurEnfant(v: unknown): v is CouleurEnfant {
  return (
    typeof v === 'string' &&
    (COULEURS_ENFANT as ReadonlyArray<string>).includes(v)
  )
}

// FNV-1a 32 bits : stable d'un appareil à l'autre, sans dépendance.
function empreinte(id: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/**
 * Couleur de chaque enfant d'une fratrie. La couleur enregistrée prime ;
 * sans elle, choix stable dérivé de l'id, en évitant si possible une
 * couleur déjà prise dans la fratrie. Indépendant de l'ordre de la liste.
 */
export function couleursEnfants(
  fratrie: ReadonlyArray<EnfantColore>,
): Map<string, CouleurEnfant> {
  const res = new Map<string, CouleurEnfant>()
  const prises = new Set<CouleurEnfant>()
  for (const e of fratrie) {
    if (estCouleurEnfant(e.color)) {
      res.set(e.id, e.color)
      prises.add(e.color)
    }
  }
  const sans = fratrie
    .filter((e) => !res.has(e.id))
    .map((e) => e.id)
    .sort()
  for (const id of sans) {
    if (res.has(id)) continue
    const depart = empreinte(id) % COULEURS_ENFANT.length
    let choix: CouleurEnfant = COULEURS_ENFANT[depart]
    for (let k = 0; k < COULEURS_ENFANT.length; k++) {
      const c = COULEURS_ENFANT[(depart + k) % COULEURS_ENFANT.length]
      if (!prises.has(c)) {
        choix = c
        break
      }
    }
    res.set(id, choix)
    prises.add(choix)
  }
  return res
}

/** Couleur d'un enfant, calculée dans sa fratrie quand elle est connue. */
export function couleurEnfant(
  enfant: EnfantColore,
  fratrie: ReadonlyArray<EnfantColore> = [enfant],
): CouleurEnfant {
  const liste = fratrie.some((e) => e.id === enfant.id)
    ? fratrie
    : [...fratrie, enfant]
  return couleursEnfants(liste).get(enfant.id) ?? COULEURS_ENFANT[0]
}

/** Teinte d'un enfant (raccourci de couleurEnfant + TEINTE_ENFANT). */
export function teinteEnfant(
  enfant: EnfantColore,
  fratrie?: ReadonlyArray<EnfantColore>,
): TeinteEnfant {
  return TEINTE_ENFANT[couleurEnfant(enfant, fratrie)]
}

/** Couleur proposée pour un nouvel enfant : la première libre. */
export function couleurProposee(
  fratrie: ReadonlyArray<EnfantColore>,
): CouleurEnfant {
  const prises = new Set(couleursEnfants(fratrie).values())
  return COULEURS_ENFANT.find((c) => !prises.has(c)) ?? COULEURS_ENFANT[0]
}
