// Tests de la logique des vues Jour / Semaine / Mois.
// Lancer : node --experimental-strip-types --test src/lib/calendrier.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  apresFinDeSerie,
  cleOccurrence,
  dansUnePause,
  decaler,
  grilleMois,
  plageVue,
} from './calendrier.ts'

const j = (y: number, m: number, d: number) => ({ y, m, d, hh: 0, mm: 0 })

test('jour : plage d’un seul jour', () => {
  const p = plageVue('jour', j(2026, 12, 14))
  assert.deepEqual(p.debut, j(2026, 12, 14))
  assert.deepEqual(p.fin, j(2026, 12, 15))
  assert.equal(p.jours.length, 1)
})

test('semaine : du lundi au lundi suivant, quel que soit le jour visé', () => {
  // 17/12/2026 = jeudi
  const p = plageVue('semaine', j(2026, 12, 17))
  assert.deepEqual(p.debut, j(2026, 12, 14))
  assert.deepEqual(p.fin, j(2026, 12, 21))
  assert.equal(p.jours.length, 7)
})

test('semaine : un dimanche reste dans la semaine qui commence le lundi précédent', () => {
  const p = plageVue('semaine', j(2026, 12, 20))
  assert.deepEqual(p.debut, j(2026, 12, 14))
})

test('mois : du 1er au 1er du mois suivant, passage d’année', () => {
  const p = plageVue('mois', j(2026, 12, 17))
  assert.deepEqual(p.debut, j(2026, 12, 1))
  assert.deepEqual(p.fin, j(2027, 1, 1))
  assert.equal(p.jours.length, 31)
})

test('mois de février non bissextile', () => {
  assert.equal(plageVue('mois', j(2027, 2, 10)).jours.length, 28)
})

test('décaler : jour, semaine, mois, y compris un 31 vers un mois plus court', () => {
  assert.deepEqual(decaler('jour', j(2026, 12, 31), 1), j(2027, 1, 1))
  assert.deepEqual(decaler('semaine', j(2026, 12, 14), -1), j(2026, 12, 7))
  assert.deepEqual(decaler('mois', j(2027, 1, 31), 1), j(2027, 2, 1))
  assert.deepEqual(decaler('mois', j(2027, 1, 15), -1), j(2026, 12, 1))
})

test('grille du mois : commence un lundi, finit un dimanche, cases hors mois marquées', () => {
  // décembre 2026 : le 1er est un mardi
  const g = grilleMois(j(2026, 12, 1))
  assert.equal(g.length % 7, 0)
  assert.deepEqual(g[0].jour, j(2026, 11, 30))
  assert.equal(g[0].dansLeMois, false)
  assert.deepEqual(g[1].jour, j(2026, 12, 1))
  assert.equal(g[1].dansLeMois, true)
  const dernier = g[g.length - 1]
  assert.deepEqual(dernier.jour, j(2027, 1, 3))
  assert.equal(g.filter((c) => c.dansLeMois).length, 31)
})

test('fin de série : un jour après la date de fin est exclu, la date elle-même incluse', () => {
  assert.equal(apresFinDeSerie(j(2027, 1, 13), '2027-01-12'), true)
  assert.equal(apresFinDeSerie(j(2027, 1, 12), '2027-01-12'), false)
  assert.equal(apresFinDeSerie(j(2027, 1, 12), null), false)
})

test('clé d’occurrence : identique pour un trajet déplacé et son créneau d’origine', () => {
  const iso = '2026-12-16T13:35:00.000Z'
  assert.equal(
    cleOccurrence('a', 'aller', iso),
    cleOccurrence('a', 'aller', new Date(iso).toISOString()),
  )
})

test('pause du parent : bornes incluses', () => {
  const pauses = [{ starts_on: '2026-12-24', ends_on: '2027-01-03' }]
  assert.equal(
    dansUnePause({ y: 2026, m: 12, d: 23, hh: 0, mm: 0 }, pauses),
    false,
  )
  assert.equal(
    dansUnePause({ y: 2026, m: 12, d: 24, hh: 0, mm: 0 }, pauses),
    true,
  )
  assert.equal(
    dansUnePause({ y: 2027, m: 1, d: 3, hh: 0, mm: 0 }, pauses),
    true,
  )
  assert.equal(
    dansUnePause({ y: 2027, m: 1, d: 4, hh: 0, mm: 0 }, pauses),
    false,
  )
})
