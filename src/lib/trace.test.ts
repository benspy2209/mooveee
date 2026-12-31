// Lancer : npm test
// Lot C6 du 30/12 : détour = trajet avec rendez-vous moins trajet habituel.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { detour, texteDetour, traceLigneDroite } from './trace.ts'

test('détour = différence des deux trajets', () => {
  assert.deepEqual(detour({ minutes: 12, km: 7.4 }, { minutes: 15, km: 8.2 }), {
    minutes: 3,
    km: 0.8,
  })
})

test('jamais de détour négatif', () => {
  assert.deepEqual(detour({ minutes: 15, km: 9 }, { minutes: 14, km: 8.5 }), {
    minutes: 0,
    km: 0,
  })
})

test('texte avec « environ »', () => {
  assert.equal(texteDetour({ minutes: 3, km: 0.8 }), 'environ +3 min · +0,8 km')
})

test('repli en ligne droite : un tronçon par paire de points', () => {
  const t = traceLigneDroite([
    { lat: 50.8, lng: 4.4 },
    { lat: 50.81, lng: 4.41 },
    { lat: 50.82, lng: 4.42 },
  ])
  assert.equal(t.source, 'ligne')
  assert.equal(t.etapes.length, 2)
  assert.deepEqual(t.coords[0], [4.4, 50.8])
  assert.ok(t.km > 0)
})
