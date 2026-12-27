// Règles des lieux partagés (demande de Stéphane, 27/12/2026). Même règle
// en base (libelle_avec_numero_maison, migration 0068) et dans la fonction
// Edge « lieux » : jamais de numéro de maison dans un lieu partagé, ni
// dans un texte envoyé à Google.

const RUES =
  '(rue|avenue|av|chauss[ée]e|ch[ée]e|dr[èe]ve|boulevard|bd|chemin|clos|square|all[ée]e|impasse|sentier|place|quai|route|straat|laan|weg|plein|dreef|steenweg|lei|baan)'
const NUMERO_APRES = new RegExp(
  `(^|[^\\p{L}])${RUES}(?=[^\\p{L}]|$)[^0-9]*[^0-9\\p{L}][0-9]+ *[a-z]? *(,|$|bte|bus|bo[iî]te|/)`,
  'iu',
)
const NUMERO_AVANT = new RegExp(
  `^ *[0-9]+ *[a-z]? *,? *${RUES}(?=[^\\p{L}]|$)`,
  'iu',
)
const NUMERO_SOUDE =
  /\p{L}(straat|laan|weg|plein|dreef|steenweg|lei|baan|kaai|singel) *[0-9]+ *[a-z]? *(,|$|bte|bus|\/)/iu
const NUMERO_EXPLICITE = /(n°|num[ée]ro) *[0-9]+/iu

/** « rue des Lilas 12 », « 12 rue des Lilas », « Kerkstraat 14 », « n° 5 ». */
export function adresseDeMaison(texte: string): boolean {
  return (
    NUMERO_APRES.test(texte) ||
    NUMERO_AVANT.test(texte) ||
    NUMERO_SOUDE.test(texte) ||
    NUMERO_EXPLICITE.test(texte)
  )
}

export const RAPPEL_POINT =
  'Choisissez un endroit où plusieurs familles peuvent se retrouver, pas devant une maison.'

export const REFUS_NUMERO =
  'Pas de numéro de maison : choisissez un croisement, un parking ou un repère connu.'

export interface PointAffiche {
  id: string
  distance_km: number | null
  rayon_km: number | null
  is_default: boolean
}

/**
 * Quartier : les points dans le rayon du parent, du plus proche au plus
 * loin, trois au maximum (le reste derrière « Voir plus »). Un point sans
 * position reste montré, après les autres. Sans zone connue, tout est
 * montré dans l'ordre reçu.
 */
export function pointsDuQuartier<T extends PointAffiche>(
  points: ReadonlyArray<T>,
  maximum = 3,
): { visibles: Array<T>; autres: Array<T> } {
  const dansLeRayon = points.filter(
    (p) =>
      p.distance_km == null ||
      p.rayon_km == null ||
      p.distance_km <= p.rayon_km,
  )
  const tries = [...dansLeRayon].sort((a, b) => {
    if (a.distance_km == null && b.distance_km == null) return 0
    if (a.distance_km == null) return 1
    if (b.distance_km == null) return -1
    return a.distance_km - b.distance_km
  })
  const horsRayon = points.filter((p) => !dansLeRayon.includes(p))
  return {
    visibles: tries.slice(0, maximum),
    autres: [...tries.slice(maximum), ...horsRayon],
  }
}

/** « à 50 m », « à 1,2 km ». */
export function distanceLisible(metres: number): string {
  if (metres < 1000) return `à ${Math.round(metres / 10) * 10} m`
  return `à ${(metres / 1000).toFixed(1).replace('.', ',')} km`
}
