import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lieuPourLeFoyer, majuscule, pointParDefaut } from './rendezvous.ts'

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

test('jamais « Domicile » : point de rendez-vous, puis commune, puis vide', async () => {
  const { lieuSansDomicile } = await import('./rendezvous.ts')
  assert.equal(
    lieuSansDomicile('Domicile', 'Parking du club', 'Uccle'),
    'Parking du club',
  )
  assert.equal(lieuSansDomicile('Domicile', null, 'Uccle'), 'Uccle')
  assert.equal(lieuSansDomicile(' domicile ', null, null), '')
  assert.equal(
    lieuSansDomicile('Hall omnisports', 'Parking', null),
    'Hall omnisports',
  )
})

test('lieuPourLeFoyer : « Maison » pour le domicile, vu par le seul foyer', async () => {
  const { lieuPourLeFoyer } = await import('./rendezvous.ts')
  assert.equal(lieuPourLeFoyer('Domicile'), 'Maison')
  assert.equal(lieuPourLeFoyer(' domicile '), 'Maison')
  assert.equal(lieuPourLeFoyer('Hall omnisports'), 'Hall omnisports')
  assert.equal(lieuPourLeFoyer(null), '')
})

test('majuscule automatique des noms d’activité et de lieu', () => {
  assert.equal(majuscule('gymnastique'), 'Gymnastique')
  assert.equal(majuscule('école du Clos'), 'École du Clos')
  assert.equal(majuscule(''), '')
  assert.equal(lieuPourLeFoyer('piscine waterloo'), 'Piscine waterloo')
})
