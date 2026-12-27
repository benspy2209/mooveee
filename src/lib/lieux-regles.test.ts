import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  adresseDeMaison,
  distanceLisible,
  pointsDuQuartier,
} from './lieux-regles.ts'

test('numéro de maison refusé, repères acceptés', () => {
  for (const t of [
    'rue des Lilas 12',
    '12 rue des Lilas',
    'Rue des Lilas 12b, Waterloo',
    'Drève Richelle 3 bte 2',
    'Kerkstraat 14',
    'Chaussée de Bruxelles 200',
    'n° 5',
  ])
    assert.equal(adresseDeMaison(t), true, t)
  for (const t of [
    'Coin rue des Lilas et avenue des Tilleuls',
    'Rue du 11 novembre',
    'Place du 25 août',
    'Arrêt bus 41',
    "Parking de l'école",
    'TC Waterloo',
    'Kerkstraat',
    'Entrée du club',
  ])
    assert.equal(adresseDeMaison(t), false, t)
})

test('quartier : trois plus proches dans le rayon, le reste derrière Voir plus', () => {
  const p = (id: string, d: number | null) => ({
    id,
    distance_km: d,
    rayon_km: 3,
    is_default: false,
  })
  const { visibles, autres } = pointsDuQuartier([
    p('loin', 2.5),
    p('hors', 7),
    p('proche', 0.3),
    p('sans', null),
    p('moyen', 1.1),
  ])
  assert.deepEqual(
    visibles.map((x) => x.id),
    ['proche', 'moyen', 'loin'],
  )
  assert.deepEqual(
    autres.map((x) => x.id),
    ['sans', 'hors'],
  )
})

test('distance lisible', () => {
  assert.equal(distanceLisible(48), 'à 50 m')
  assert.equal(distanceLisible(1234), 'à 1,2 km')
})
