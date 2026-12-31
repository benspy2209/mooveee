// Lancer : npm test
// Retour du 30/12, B4 : une ligne par activité et par jour (aller et
// retour ensemble), et l'état qui attend une action.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { grouperLignes, heureCourte } from './trouver-lignes.ts'
import type { TrajetLigne } from './trouver-lignes.ts'

function t(p: Partial<TrajetLigne>): TrajetLigne {
  return {
    id: 'x',
    activity_id: 'tennis',
    direction: 'aller',
    scheduled_at: '2027-01-04T13:09:00Z',
    status: 'non_couvert',
    driver_id: null,
    covered_by_trip_id: null,
    activities: { label: 'tennis' },
    trip_children: [{ children: { first_name: 'Zoé' } }],
    ...p,
  }
}

test('aller et retour du même jour : une seule ligne', () => {
  const l = grouperLignes(
    [
      t({ id: 'a' }),
      t({ id: 'r', direction: 'retour', scheduled_at: '2027-01-04T15:20:00Z' }),
    ],
    new Map(),
  )
  assert.equal(l.length, 1)
  assert.equal(l[0].titre, 'Zoé · Tennis')
  assert.deepEqual(
    l[0].legs.map((x) => x.id),
    ['a', 'r'],
  )
  assert.equal(l[0].etat, 'a_organiser')
})

test('une réponse à accepter passe avant tout', () => {
  const l = grouperLignes(
    [
      t({ id: 'a' }),
      t({ id: 'r', direction: 'retour', scheduled_at: '2027-01-04T15:20:00Z' }),
    ],
    new Map([
      ['a', 'recherche'],
      ['r', 'trouve'],
    ]),
  )
  assert.equal(l[0].etat, 'a_accepter')
})

test('trajet conduit par le foyer : ignoré ; trajet couvert : confirmé', () => {
  const l = grouperLignes(
    [
      t({ id: 'a', driver_id: 'u1' }),
      t({ id: 'b', activity_id: 'judo', covered_by_trip_id: 'd1' }),
    ],
    new Map(),
  )
  assert.equal(l.length, 1)
  assert.equal(l[0].etat, 'confirme')
})

test('deux jours différents : deux lignes', () => {
  const l = grouperLignes(
    [t({ id: 'a' }), t({ id: 'b', scheduled_at: '2027-01-11T13:09:00Z' })],
    new Map(),
  )
  assert.equal(l.length, 2)
})

test('heure courte « 14 h 09 »', () => {
  assert.equal(heureCourte('2027-01-04T13:09:00Z'), '14 h 09')
})
