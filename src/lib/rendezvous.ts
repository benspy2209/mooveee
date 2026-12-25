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
