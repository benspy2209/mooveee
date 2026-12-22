import { test } from 'node:test'
import assert from 'node:assert/strict'
import { traduireErreurAuth } from './erreurs-auth.ts'

test('code expiré traduit', () => {
  assert.match(traduireErreurAuth('Token has expired or is invalid'), /expiré/)
})
test('limite de fréquence traduite', () => {
  assert.match(
    traduireErreurAuth(
      'For security purposes, you can only request this after 42 seconds.',
    ),
    /Patientez/,
  )
  assert.match(traduireErreurAuth('Email rate limit exceeded'), /Patientez/)
})
test('adresse invalide traduite', () => {
  assert.match(
    traduireErreurAuth('Unable to validate email address: invalid format'),
    /pas valide/,
  )
})
test('message inconnu jamais montré en anglais', () => {
  const t = traduireErreurAuth('Something odd happened')
  assert.doesNotMatch(t, /Something/)
})
