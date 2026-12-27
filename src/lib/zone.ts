// Lot 14 (étape 2) : zone de départ, recherche de lieux du plus proche au
// plus loin, filtre à vol d'oiseau avant tout appel d'itinéraire.
// Aucune adresse exacte : les coordonnées envoyées à un service externe
// sont arrondies à trois décimales (une centaine de mètres) et ne
// portent ni nom ni adresse.

export interface Point {
  lat: number
  lng: number
}

export interface Bbox {
  minLat: number
  minLng: number
  maxLat: number
  maxLng: number
}

export type TypeLieu = 'ville' | 'campagne'

/** Rayon minimum de la zone de départ, selon la densité du lieu. */
export const RAYON_MIN_KM: Record<TypeLieu, number> = { ville: 2, campagne: 5 }
export const RAYON_MAX_KM = 50

/** Au-delà, deux points ne sont jamais « sur le chemin » : pas d'appel. */
export const SEUIL_VOL_OISEAU_KM = 40

const BELGIQUE: Bbox = {
  minLat: 49.45,
  minLng: 2.5,
  maxLat: 51.55,
  maxLng: 6.45,
}
// Belgique et pays voisins (Pays-Bas, Luxembourg, nord de la France,
// ouest de l'Allemagne). Jamais au-delà.
const VOISINS: Bbox = {
  minLat: 47.0,
  minLng: 1.6,
  maxLat: 53.7,
  maxLng: 9.5,
}

export function distanceKm(a: Point, b: Point): number {
  const R = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

export function bboxAutour(c: Point, km: number): Bbox {
  const dLat = km / 111
  const dLng = km / (111 * Math.cos((c.lat * Math.PI) / 180))
  return {
    minLat: c.lat - dLat,
    maxLat: c.lat + dLat,
    minLng: c.lng - dLng,
    maxLng: c.lng + dLng,
  }
}

/** Zone de recherche selon la saisie : environs, puis Belgique, puis voisins. */
export function bboxRecherche(saisie: string, centre: Point): Bbox {
  const n = saisie.trim().length
  if (n <= 3) return bboxAutour(centre, 25)
  if (n <= 5) return BELGIQUE
  return VOISINS
}

export function trierParDistance<
  T extends { lat: number | null; lng: number | null },
>(liste: Array<T>, centre: Point): Array<T> {
  const d = (t: T) =>
    t.lat == null || t.lng == null
      ? Number.POSITIVE_INFINITY
      : distanceKm(centre, { lat: t.lat, lng: t.lng })
  return [...liste].sort((a, b) => d(a) - d(b))
}

export function rayonValide(type: TypeLieu, km: number): boolean {
  return km >= RAYON_MIN_KM[type] && km <= RAYON_MAX_KM
}

export function arrondirCoord(p: Point): Point {
  return {
    lat: Math.round(p.lat * 1000) / 1000,
    lng: Math.round(p.lng * 1000) / 1000,
  }
}

export function vautUnAppelGoogle(a: Point, b: Point): boolean {
  return distanceKm(a, b) <= SEUIL_VOL_OISEAU_KM
}

/** Type de lieu déduit du type OSM de la commune choisie. */
export function typeLieuOsm(osmValue: string | undefined): TypeLieu {
  return osmValue === 'city' || osmValue === 'town' ? 'ville' : 'campagne'
}
