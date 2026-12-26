import { test } from 'node:test'
import assert from 'node:assert/strict'
import { remisesRestantes } from './remises.ts'

test("remisesRestantes : l'enfant du conducteur n'a pas de remise à déclarer", () => {
  const aBord = [
    { trip_id: 't1', child_id: 'test' },
    { trip_id: 't1', child_id: 'zoe' },
  ]
  const evenements = [{ trip_id: 't1', child_id: 'test', kind: 'remise_confirmee' }]
  assert.equal(remisesRestantes('t1', aBord, evenements, new Set(['zoe'])), 0)
  assert.equal(remisesRestantes('t1', aBord, [], new Set(['zoe'])), 1)
  assert.equal(remisesRestantes('t1', aBord, [], new Set()), 2)
})

test('remisesRestantes : une arrivée finale clôt tout le trajet', () => {
  const aBord = [{ trip_id: 't1', child_id: 'a' }]
  const evenements = [{ trip_id: 't1', child_id: null, kind: 'arrivee_finale' }]
  assert.equal(remisesRestantes('t1', aBord, evenements, new Set()), 0)
})
