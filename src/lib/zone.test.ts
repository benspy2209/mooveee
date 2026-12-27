// Lancer : npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  RAYON_MIN_KM,
  arrondirCoord,
  bboxRecherche,
  distanceKm,
  rayonValide,
  trierParDistance,
  vautUnAppelGoogle,
} from './zone.ts'

const WATERLOO = { lat: 50.715, lng: 4.399 }
const WAVRE = { lat: 50.717, lng: 4.601 }
const NAMUR = { lat: 50.467, lng: 4.867 }

test('distanceKm : Waterloo–Wavre environ 14 km', () => {
  const d = distanceKm(WATERLOO, WAVRE)
  assert.ok(d > 13 && d < 15, String(d))
})

test('bboxRecherche : s’élargit avec la saisie, jamais le monde', () => {
  const court = bboxRecherche('Wa', WATERLOO)
  const moyen = bboxRecherche('Wate', WATERLOO)
  const long = bboxRecherche('Waterlo', WATERLOO)
  // Deux lettres : environs (Wavre dedans, pas Namur).
  assert.ok(dans(court, WAVRE))
  assert.ok(!dans(court, NAMUR))
  // Quatre lettres : la Belgique.
  assert.ok(dans(moyen, NAMUR))
  assert.ok(!dans(moyen, { lat: 48.85, lng: 2.35 })) // Paris
  // Plus long : pays voisins, mais jamais l’Amérique.
  assert.ok(dans(long, { lat: 48.85, lng: 2.35 }))
  assert.ok(!dans(long, { lat: 40.71, lng: -74.0 })) // New York
  assert.ok(!dans(long, { lat: 50.87, lng: -1.02 })) // Waterlooville, Angleterre
})

test('trierParDistance : du plus proche au plus loin', () => {
  const tri = trierParDistance(
    [
      { label: 'Namur', ...NAMUR },
      { label: 'Wavre', ...WAVRE },
      { label: 'Sans coordonnées', lat: null, lng: null },
    ],
    WATERLOO,
  )
  assert.deepEqual(
    tri.map((t) => t.label),
    ['Wavre', 'Namur', 'Sans coordonnées'],
  )
})

test('rayonValide : jamais sous le minimum du lieu', () => {
  assert.equal(rayonValide('ville', RAYON_MIN_KM.ville - 0.5), false)
  assert.equal(rayonValide('ville', RAYON_MIN_KM.ville), true)
  assert.equal(rayonValide('campagne', RAYON_MIN_KM.ville), false)
  assert.equal(rayonValide('campagne', 20), true)
  assert.equal(rayonValide('campagne', 60), false)
})

test('arrondirCoord : trois décimales, rien de plus précis vers Google', () => {
  assert.deepEqual(arrondirCoord({ lat: 50.715432, lng: 4.399987 }), {
    lat: 50.715,
    lng: 4.4,
  })
})

test('vautUnAppelGoogle : filtre à vol d’oiseau', () => {
  assert.equal(vautUnAppelGoogle(WATERLOO, WAVRE), true)
  assert.equal(vautUnAppelGoogle(WATERLOO, { lat: 51.22, lng: 4.4 }), false) // Anvers
})

function dans(
  b: { minLat: number; minLng: number; maxLat: number; maxLng: number },
  p: { lat: number; lng: number },
) {
  return (
    p.lat >= b.minLat &&
    p.lat <= b.maxLat &&
    p.lng >= b.minLng &&
    p.lng <= b.maxLng
  )
}
