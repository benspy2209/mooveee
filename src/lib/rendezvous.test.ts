import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pointParDefaut } from './rendezvous.ts'

const points = [{ id: 'p1', label: 'Parking du club', is_default: true }]

test('rendez-vous : le point du club pour aller au club', () => {
  assert.equal(
    pointParDefaut('Tennis Club des Étangs', 'Tennis Club des Etangs', points),
    'p1',
  )
})

test('rendez-vous : rien pour aller au solfège', () => {
  assert.equal(
    pointParDefaut(
      'Académie de musique — Solfège',
      'Tennis Club des Étangs',
      points,
    ),
    '',
  )
})
