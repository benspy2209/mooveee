// Lancer : npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  invitationLink,
  normalizeShareToken,
  shareRequestMessage,
} from './invitation.ts'

const jeton = '0123456789abcdef0123456789abcdef'

test('le lien porte le code du hub et, si présent, le jeton de partage', () => {
  assert.equal(
    invitationLink('ABC234', 'https://mooveee.app'),
    'https://mooveee.app/rejoindre?code=ABC234',
  )
  assert.equal(
    invitationLink('ABC234', 'https://mooveee.app', jeton),
    `https://mooveee.app/rejoindre?code=ABC234&l=${jeton}`,
  )
})

test('un jeton mal formé est ignoré', () => {
  assert.equal(normalizeShareToken(jeton.toUpperCase()), jeton)
  assert.equal(normalizeShareToken('zzz'), null)
  assert.equal(normalizeShareToken(undefined), null)
  assert.equal(normalizeShareToken(`${jeton}0`), null)
})

test('le message dit le besoin sans domicile ni donnée de l’enfant', () => {
  const aller = shareRequestMessage({
    hubName: 'TC Wimbledon',
    direction: 'aller',
    lieu: 'Tennis Club des Étangs',
    jour: 'mercredi 23 décembre',
    heure: '14:35',
    link: 'https://x/rejoindre?code=ABC234',
  })
  assert.match(aller, /emmener mon enfant à « Tennis Club des Étangs »/)
  assert.match(aller, /mercredi 23 décembre vers 14:35/)
  assert.match(aller, /rejoins « TC Wimbledon »/)

  const retour = shareRequestMessage({
    hubName: 'TC Wimbledon',
    direction: 'retour',
    lieu: 'Tennis Club des Étangs',
    jour: 'mercredi',
    heure: '16:35',
    link: 'l',
  })
  assert.match(
    retour,
    /ramener mon enfant de « Tennis Club des Étangs » à la maison/,
  )
  assert.doesNotMatch(aller + retour, /Domicile/)
})
