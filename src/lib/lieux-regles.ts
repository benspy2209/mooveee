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

interface SuggestionPosee {
  externalId: string
  label: string
  lat: number | null
  lng: number | null
}

function metresEntre(a: SuggestionPosee, b: SuggestionPosee): number {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null)
    return Number.POSITIVE_INFINITY
  const R = 6371000
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

/**
 * Dossier budget de Stéphane (27/12/2026) : l'annuaire Mooveee d'abord,
 * OpenStreetMap ensuite. Un résultat OSM déjà dans l'annuaire (même
 * identifiant, ou même nom à moins de 150 m) n'est pas répété.
 */
export function fusionnerSuggestions<T extends SuggestionPosee>(
  annuaire: Array<T>,
  osm: Array<T>,
  max = 6,
): Array<T> {
  const nom = (s: T) => s.label.trim().toLowerCase()
  const resultat: Array<T> = [...annuaire]
  for (const s of osm) {
    const doublon = resultat.some(
      (r) =>
        r.externalId === s.externalId ||
        (nom(r) === nom(s) && metresEntre(r, s) < 150),
    )
    if (!doublon) resultat.push(s)
  }
  return resultat.slice(0, max)
}

// ---------------------------------------------------------------------------
// Mots génériques (topo de Stéphane, point 9) : « piscine waterloo » =
// les lieux de type piscine à Waterloo. Photon cherche dans les NOMS et
// ne comprend pas « piscine » : la saisie est coupée en un genre de lieu
// (filtre osm_tag de Photon) et le reste (commune ou nom).
// ---------------------------------------------------------------------------

/** Types proposés quand un parent ajoute un lieu (places.place_type). */
export const TYPES_LIEU_PARENT = [
  { code: 'piscine', libelle: 'Piscine' },
  { code: 'ecole', libelle: 'École' },
  { code: 'club_sport', libelle: 'Club de sport' },
  { code: 'salle_sport', libelle: 'Salle de sport' },
  { code: 'stade', libelle: 'Stade' },
  { code: 'academie_musique', libelle: 'Académie, musique' },
  { code: 'autre', libelle: 'Autre' },
] as const
export type TypeLieuParent = (typeof TYPES_LIEU_PARENT)[number]['code']

export interface GenreLieu {
  code: string
  /** Type proposé par défaut dans « Ajouter ce lieu ». */
  typeParent: TypeLieuParent
  /** Formes reconnues, sans accents, au singulier. */
  mots: Array<string>
  /** Tags OSM propres au genre (classés en premier). */
  tagsForts: Array<string>
  /** Tags OSM voisins (une piscine est souvent un « centre sportif »). */
  tagsLarges: Array<string>
}

const SPORT = 'leisure:sports_centre'

export const GENRES_LIEU: ReadonlyArray<GenreLieu> = [
  {
    code: 'piscine',
    typeParent: 'piscine',
    mots: ['piscine', 'centre aquatique', 'bassin de natation', 'natation'],
    tagsForts: ['leisure:swimming_pool', 'leisure:water_park'],
    tagsLarges: [SPORT],
  },
  {
    code: 'musique',
    typeParent: 'academie_musique',
    mots: [
      'academie de musique',
      'ecole de musique',
      'conservatoire',
      'academie',
    ],
    tagsForts: ['amenity:music_school'],
    tagsLarges: ['amenity:school', 'amenity:arts_centre'],
  },
  {
    code: 'danse',
    typeParent: 'autre',
    mots: ['ecole de danse', 'academie de danse', 'danse'],
    tagsForts: ['amenity:dancing_school', 'leisure:dance'],
    tagsLarges: [SPORT],
  },
  {
    code: 'ecole',
    typeParent: 'ecole',
    mots: [
      'ecole primaire',
      'ecole maternelle',
      'ecole secondaire',
      'ecole',
      'athenee',
      'lycee',
      'college',
      'institut',
      'school',
    ],
    tagsForts: ['amenity:school', 'amenity:kindergarten', 'amenity:college'],
    tagsLarges: [],
  },
  {
    code: 'salle_sport',
    typeParent: 'salle_sport',
    mots: [
      'salle de sport',
      'salle de gym',
      'salle de fitness',
      'salle omnisport',
      'hall omnisport',
      'hall sportif',
      'complexe sportif',
      'centre sportif',
      'fitness',
      'gym',
    ],
    tagsForts: [SPORT, 'leisure:fitness_centre', 'leisure:sports_hall'],
    tagsLarges: [],
  },
  {
    code: 'football',
    typeParent: 'club_sport',
    mots: [
      'terrain de football',
      'terrain de foot',
      'club de football',
      'club de foot',
      'football',
      'foot',
    ],
    tagsForts: ['leisure:pitch', 'leisure:stadium'],
    tagsLarges: [SPORT],
  },
  {
    code: 'stade',
    typeParent: 'stade',
    mots: ['terrain de sport', 'stade'],
    tagsForts: ['leisure:stadium', 'leisure:pitch'],
    tagsLarges: [SPORT],
  },
  {
    code: 'tennis',
    typeParent: 'club_sport',
    mots: ['club de tennis', 'tennis', 'padel'],
    tagsForts: [SPORT, 'leisure:pitch'],
    tagsLarges: [],
  },
  {
    code: 'hockey',
    typeParent: 'club_sport',
    mots: ['club de hockey', 'hockey'],
    tagsForts: ['leisure:pitch', SPORT],
    tagsLarges: ['leisure:stadium'],
  },
  {
    code: 'club',
    typeParent: 'club_sport',
    mots: ['club de sport', 'club sportif', 'club'],
    tagsForts: [SPORT, 'leisure:pitch', 'leisure:stadium'],
    tagsLarges: [],
  },
  {
    code: 'bibliotheque',
    typeParent: 'autre',
    mots: ['bibliotheque', 'mediatheque', 'ludotheque'],
    tagsForts: ['amenity:library', 'amenity:toy_library'],
    tagsLarges: [],
  },
  {
    code: 'scouts',
    typeParent: 'autre',
    mots: ['unite scoute', 'local scout', 'scout', 'patro'],
    tagsForts: ['club:scout'],
    tagsLarges: [],
  },
  {
    code: 'creche',
    typeParent: 'autre',
    mots: ['accueil extrascolaire', 'creche', 'garderie'],
    tagsForts: ['amenity:kindergarten', 'amenity:childcare'],
    tagsLarges: [],
  },
  {
    code: 'parc',
    typeParent: 'autre',
    mots: ['plaine de jeux', 'aire de jeux', 'parc'],
    tagsForts: ['leisure:park', 'leisure:playground'],
    tagsLarges: [],
  },
]

/** Minuscules, sans accents. */
export function sansAccents(texte: string): string {
  return texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

// « piscines » = « piscine », « omnisports » = « omnisport ».
function memeMot(saisi: string, attendu: string): boolean {
  const m = sansAccents(saisi)
  return m === attendu || m === `${attendu}s` || m === `${attendu}x`
}

const LIAISONS = new Set([
  'de',
  'du',
  'des',
  'd',
  'a',
  'au',
  'aux',
  'la',
  'le',
  'les',
  'l',
  'van',
  'in',
])

export interface RechercheAnalysee {
  genre: GenreLieu | null
  /** Ce qui reste une fois le mot générique retiré (commune ou nom). */
  reste: string
}

/**
 * « piscine Waterloo » → genre piscine, reste « Waterloo ».
 * « Waterloo piscines », « école de musique de Braine » aussi.
 * Sans mot générique : genre null, reste = la saisie.
 */
export function analyserRecherche(saisie: string): RechercheAnalysee {
  const mots = saisie
    .replace(/[’']/g, ' ')
    .split(/[\s,;]+/)
    .filter(Boolean)
  const candidats = GENRES_LIEU.flatMap((genre) =>
    genre.mots.map((forme) => ({ genre, forme: forme.split(' ') })),
  ).sort((a, b) => b.forme.length - a.forme.length)

  const nettoyer = (reste: Array<string>) => {
    const r = [...reste]
    while (r.length > 0 && LIAISONS.has(sansAccents(r[0]))) r.shift()
    while (r.length > 0 && LIAISONS.has(sansAccents(r[r.length - 1]))) r.pop()
    return r.join(' ')
  }

  for (const { genre, forme } of candidats) {
    if (mots.length < forme.length) continue
    const debut = forme.every((f, i) => memeMot(mots[i], f))
    if (debut) return { genre, reste: nettoyer(mots.slice(forme.length)) }
    const decalage = mots.length - forme.length
    const fin = forme.every((f, i) => memeMot(mots[decalage + i], f))
    if (fin) return { genre, reste: nettoyer(mots.slice(0, decalage)) }
  }
  return { genre: null, reste: saisie.trim() }
}

interface SuggestionTypee {
  label: string
  municipality: string | null
  categorie?: string | null
}

/**
 * Classement d'une recherche par genre : d'abord les lieux de la commune
 * tapée, puis ceux qui portent un tag propre au genre ou son nom
 * (« Piscine de Rixensart »). À égalité, l'ordre reçu (distance) reste.
 */
export function classerParGenre<T extends SuggestionTypee>(
  liste: Array<T>,
  genre: GenreLieu,
  reste: string,
): Array<T> {
  const commune = sansAccents(reste).replace(/[^a-z0-9]/g, '')
  const score = (s: T) => {
    const ville = sansAccents(s.municipality ?? '').replace(/[^a-z0-9]/g, '')
    const dansLaCommune = commune.length >= 3 && ville === commune ? 2 : 0
    const nom = sansAccents(s.label)
    const fort =
      (s.categorie != null && genre.tagsForts.includes(s.categorie)) ||
      genre.mots.some((m) => nom.includes(m))
        ? 1
        : 0
    return dansLaCommune + fort
  }
  return liste
    .map((s, i) => ({ s, i, n: score(s) }))
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .map((x) => x.s)
}

/** Site web d'un lieu : https uniquement (même règle qu'en base). */
export function siteValide(url: string): boolean {
  return /^https:\/\/[^\s<>"']+$/.test(url.trim()) && url.trim().length <= 300
}
