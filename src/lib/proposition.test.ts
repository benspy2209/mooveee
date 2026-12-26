// Lancer : npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { changementsProposition } from './proposition.ts'

const base = {
  pickup_label: 'Garderie',
  pickup_at: '2026-12-23T15:30:00Z',
  relay_label: null,
  relay_at: null,
  relay_adult: null,
  dropoff_label: 'Tennis',
  receiver_name: 'Le moniteur',
  booster: 'non_requis',
  emergency: 'Appeler Marc',
  note: null,
}

test('aucune différence : liste vide', () => {
  assert.deepEqual(changementsProposition(base, { ...base }), [])
})

test('heure, adulte qui reçoit et relais ajoutés sont signalés', () => {
  const c = changementsProposition(base, {
    ...base,
    pickup_at: '2026-12-23T15:45:00Z',
    receiver_name: 'Julie',
    relay_label: 'Gare',
    relay_at: '2026-12-23T16:00:00Z',
    relay_adult: 'Mamie',
  })
  assert.deepEqual(c, [
    'Prise en charge',
    'Relais',
    'Adulte qui reçoit l’enfant',
  ])
})

test('une note vidée compte comme un changement', () => {
  assert.deepEqual(
    changementsProposition({ ...base, note: 'Sac rouge' }, base),
    ['Note'],
  )
})

test('la même heure écrite autrement ne compte pas', () => {
  assert.deepEqual(
    changementsProposition(base, {
      ...base,
      pickup_at: '2026-12-23T15:30:00+00:00',
    }),
    [],
  )
})

test('détail : « Départ : 11h35 → 12h05 » et lieu avant → après', async () => {
  const { detailChangements } = await import('./proposition.ts')
  const avant = { ...base, pickup_at: '2026-12-28T10:35:00Z' }
  const apres = {
    ...base,
    pickup_at: '2026-12-28T11:05:00Z',
    pickup_label: 'Parking du club',
  }
  assert.deepEqual(detailChangements(avant, apres), [
    'Départ : 11h35 → 12h05',
    'Prise en charge : Garderie → Parking du club',
  ])
})
