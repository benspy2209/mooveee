// Lancer : npm test
// Lot D du 30/12 : le macaron mesure le trajet (horaire 40, détour 40,
// places et retour 20), jamais la personne.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calculerMacaron, couleurMacaron } from './macaron.ts'

const base = {
  ecartHoraireMin: 0,
  detourMin: 0,
  placesOk: true,
  retourDemande: false,
  retourCouvert: false,
}

test('trajet parfait = 100 %, vert', () => {
  const m = calculerMacaron(base)
  assert.equal(m.pct, 100)
  assert.equal(m.couleur, 'vert')
})

test('30 min d écart et 15 min de détour = hors chemin', () => {
  const m = calculerMacaron({ ...base, ecartHoraireMin: 30, detourMin: 15 })
  assert.equal(m.pct, 20)
  assert.equal(m.couleur, 'gris')
})

test('pas assez de places : 0 sur la part places', () => {
  assert.equal(calculerMacaron({ ...base, placesOk: false }).placesRetour, 0)
})

test('retour demandé mais pas couvert : demi-points', () => {
  const m = calculerMacaron({ ...base, retourDemande: true })
  assert.equal(m.placesRetour, 10)
  assert.equal(m.pct, 90)
})

test('inconnu = moitié des points, pas zéro', () => {
  const m = calculerMacaron({ ...base, ecartHoraireMin: null, detourMin: null })
  assert.equal(m.pct, 60)
})

test('seuils de couleur', () => {
  assert.equal(couleurMacaron(76), 'vert')
  assert.equal(couleurMacaron(75), 'orange')
  assert.equal(couleurMacaron(50), 'orange')
  assert.equal(couleurMacaron(49), 'gris')
})
