// Correspondance de libellés de lieux (sans distance : les lieux restent
// des libellés texte). Utilisée par les suggestions du cercle et par le
// choix du point de rendez-vous à la publication.
function normalizeLabel(value: string | null): string {
  return (value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function labelMatch(
  a: string | null,
  b: string | null,
): 'identique' | 'similaire' | null {
  const na = normalizeLabel(a)
  const nb = normalizeLabel(b)
  if (!na || !nb) return null
  if (na === nb) return 'identique'
  if (na.includes(nb) || nb.includes(na)) return 'similaire'
  const ta = new Set(na.split(' ').filter((w) => w.length > 2))
  const tb = new Set(nb.split(' ').filter((w) => w.length > 2))
  const overlap = [...ta].filter((w) => tb.has(w)).length
  if (overlap > 0 && overlap >= Math.min(ta.size, tb.size) / 2) {
    return 'similaire'
  }
  return null
}

// Document unique (C) : « Parking du club » ne doit pas être proposé pour
// aller au solfège. Le point est présélectionné seulement si le lieu de
// l'activité correspond au lieu du cercle ou au point lui-même. Sinon,
// champ vide : le conducteur choisit.
export function pointParDefaut(
  lieuActivite: string | null,
  lieuCercle: string | null,
  points: ReadonlyArray<{ id: string; label: string; is_default: boolean }>,
): string {
  const parLibelle = points.find((p) => labelMatch(lieuActivite, p.label))
  if (parLibelle) return parLibelle.id
  if (labelMatch(lieuActivite, lieuCercle)) {
    return points.find((p) => p.is_default)?.id ?? ''
  }
  return ''
}

// Tests du 25/12 : « Domicile » n'est jamais montré ni envoyé à une autre
// famille. Même règle que hub_trips_view (0046) : le point de rendez-vous,
// sinon la commune acceptée, sinon rien (le parent complète).
export function lieuSansDomicile(
  libelle: string | null,
  pointRendezVous: string | null,
  commune: string | null,
): string {
  if (libelle && libelle.trim().toLowerCase() !== 'domicile') return libelle
  return pointRendezVous?.trim() || commune?.trim() || ''
}

export function estDomicile(libelle: string | null): boolean {
  return (libelle ?? '').trim().toLowerCase() === 'domicile'
}

// Stéphane, 26/12 : le calendrier n'est vu que par le foyer, il peut dire
// « Maison ». La règle « jamais Domicile » vaut pour les autres familles.
export function lieuPourLeFoyer(libelle: string | null): string {
  if (estDomicile(libelle)) return 'Maison'
  return majuscule(libelle?.trim() ?? '')
}

// Topo du 28/12, point 1 : « piscine waterloo » s'affiche « Piscine
// waterloo », comme « Solfège ». Seule la première lettre change.
export function majuscule(texte: string): string {
  return texte
    ? texte.charAt(0).toLocaleUpperCase('fr-BE') + texte.slice(1)
    : ''
}
