import { test } from 'node:test'
import assert from 'node:assert/strict'
import { statutTrajet } from './parcours.ts'

const base = {
  annule: false,
  conducteurId: null,
  mesUserIds: ['u1'],
  publieAuHub: false,
  demandesEnAttente: 0,
}
const maintenant = new Date('2026-12-25T10:00:00Z')

test('trajet passé sans conducteur : « Passé », jamais « À organiser »', () => {
  assert.equal(
    statutTrajet({ ...base, scheduledAt: '2026-12-24T08:00:00Z', maintenant }),
    'passe',
  )
  assert.equal(
    statutTrajet({ ...base, scheduledAt: '2026-12-26T08:00:00Z', maintenant }),
    'a_organiser',
  )
})
