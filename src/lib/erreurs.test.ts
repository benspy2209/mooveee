import { test } from 'node:test'
import assert from 'node:assert/strict'
import { messageErreur } from './erreurs.ts'

test('refus SQL en français passé tel quel', () => {
  assert.equal(
    messageErreur({ code: 'P0001', message: 'Ce trajet est déjà parti.' }),
    'Ce trajet est déjà parti.',
  )
})
test('doublon traduit', () => {
  assert.match(
    messageErreur({
      code: '23505',
      message:
        'duplicate key value violates unique constraint "hub_members_pkey"',
    }),
    /déjà enregistré/,
  )
})
test('droits traduits', () => {
  assert.match(
    messageErreur({
      code: '42501',
      message: 'new row violates row-level security policy for table "trips"',
    }),
    /pas permise/,
  )
})
test('réseau traduit', () => {
  assert.match(messageErreur('TypeError: Failed to fetch'), /connexion/)
})
test('message anglais inconnu jamais montré brut', () => {
  assert.equal(
    messageErreur('Something went wrong'),
    'L’action n’a pas abouti. Réessayez dans un instant.',
  )
})
test('phrase française sans code gardée', () => {
  assert.equal(
    messageErreur('Réponse inattendue du serveur'),
    'Réponse inattendue du serveur',
  )
})
test('ancien mot « hub » remplacé', () => {
  assert.equal(
    messageErreur({ code: 'P0001', message: 'Réservé aux admins du hub.' }),
    'Réservé aux admins du cercle.',
  )
})
