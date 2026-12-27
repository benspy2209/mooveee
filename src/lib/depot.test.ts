// Lancer : npm test
// Lot 3 (étape 2) : le bouton unique du conducteur reprend le dépôt convenu.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { libelleAccueil, libelleBoutonDepot } from './fiche-trajet.ts'
import type { FicheAccord } from './fiche-trajet.ts'

const accord: FicheAccord = {
  request_id: 'r1',
  version: 1,
  pickup_label: 'Parking du club',
  pickup_at: '2027-01-20T16:00:00Z',
  dropoff_label: 'Académie de musique',
  receiver_name: 'Mamie Josée',
  dropoff_mode: 'adulte',
  child_id: 'c1',
  booster: 'non_requis',
  emergency: '0470',
  note: null,
}

test('remis à un adulte : le bouton nomme l’adulte', () => {
  assert.equal(libelleBoutonDepot(accord), 'Remis à Mamie Josée')
  assert.equal(libelleAccueil(accord), 'Mamie Josée')
})

test('déposé à un lieu : le bouton nomme le lieu', () => {
  const a = { ...accord, dropoff_mode: 'lieu', receiver_name: '' }
  assert.equal(libelleBoutonDepot(a), 'Déposé à Académie de musique')
  assert.equal(libelleAccueil(a), 'Déposé au lieu convenu')
})

test('il rentre seul', () => {
  const a = { ...accord, dropoff_mode: 'seul', receiver_name: '' }
  assert.equal(libelleBoutonDepot(a), 'Déposé, il rentre seul')
  assert.equal(libelleAccueil(a), 'Il rentre seul, il a la clé')
})

test('sans accord connu : libellé neutre', () => {
  assert.equal(libelleBoutonDepot(undefined), 'Enfant déposé')
})
