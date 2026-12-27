import assert from 'node:assert/strict'
import { test } from 'node:test'

import { jourBruxelles, periodeDe } from './vacances.ts'
import { statutTrajet } from './parcours.ts'

const NOEL = [{ du: '2026-12-21', au: '2027-01-03', nom: 'Vacances d’hiver' }]

test('un trajet du 28/12 est dans les vacances d’hiver', () => {
  assert.equal(periodeDe('2026-12-28T15:00:00Z', NOEL)?.nom, 'Vacances d’hiver')
})

test('le dernier jour est inclus, le lendemain non (heure de Bruxelles)', () => {
  // 23 h 30 le 3 janvier à Bruxelles : encore en vacances.
  assert.equal(jourBruxelles('2027-01-03T22:30:00Z'), '2027-01-03')
  assert.ok(periodeDe('2027-01-03T22:30:00Z', NOEL) !== null)
  // 0 h 30 le 4 janvier à Bruxelles : reprise.
  assert.ok(periodeDe('2027-01-03T23:30:00Z', NOEL) === null)
})

test('pendant les vacances, sans conducteur : « Vacances », jamais « À organiser »', () => {
  const base = {
    annule: false,
    conducteurId: null,
    mesUserIds: ['a'],
    publieAuHub: false,
    demandesEnAttente: 0,
    scheduledAt: '2026-12-28T15:00:00Z',
    maintenant: new Date('2026-12-27T10:00:00Z'),
  }
  assert.equal(statutTrajet({ ...base, enVacances: true }), 'vacances')
  assert.equal(statutTrajet({ ...base, enVacances: false }), 'a_organiser')
})

test('pendant les vacances, ce qui est déjà engagé reste visible', () => {
  const base = {
    annule: false,
    mesUserIds: ['a'],
    publieAuHub: false,
    demandesEnAttente: 0,
    scheduledAt: '2026-12-28T15:00:00Z',
    maintenant: new Date('2026-12-27T10:00:00Z'),
    enVacances: true,
  }
  assert.equal(statutTrajet({ ...base, conducteurId: 'a' }), 'je_conduis')
  assert.equal(
    statutTrajet({ ...base, conducteurId: null, publieAuHub: true }),
    'aide_demandee',
  )
})
