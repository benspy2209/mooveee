// Lancer : npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { diagnostiquer } from './push-etat.ts'

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1'
const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'

const base = {
  standalone: false,
  pushSupporte: true,
  permission: 'default' as const,
  abonne: false,
}

test('iPhone dans Safari : il faut d’abord ajouter Mooveee à l’écran d’accueil', () => {
  assert.equal(
    diagnostiquer({
      ...base,
      userAgent: IPHONE,
      pushSupporte: false,
      permission: null,
    }),
    'iphone_a_installer',
  )
})

test('iPhone installé : on peut activer', () => {
  assert.equal(
    diagnostiquer({ ...base, userAgent: IPHONE, standalone: true }),
    'inactif',
  )
})

test('Android : actif seulement si permission ET abonnement', () => {
  assert.equal(diagnostiquer({ ...base, userAgent: ANDROID }), 'inactif')
  assert.equal(
    diagnostiquer({ ...base, userAgent: ANDROID, permission: 'granted' }),
    'inactif',
  )
  assert.equal(
    diagnostiquer({
      ...base,
      userAgent: ANDROID,
      permission: 'granted',
      abonne: true,
    }),
    'actif',
  )
  assert.equal(
    diagnostiquer({ ...base, userAgent: ANDROID, permission: 'denied' }),
    'refuse',
  )
})

test('navigateur sans push', () => {
  assert.equal(
    diagnostiquer({
      ...base,
      userAgent: ANDROID,
      pushSupporte: false,
      permission: null,
    }),
    'non_supporte',
  )
})
