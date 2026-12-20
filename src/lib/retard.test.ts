// Lancer : npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lectureRetard } from './retard.ts'

const prevu = '2026-12-23T15:50:00Z'

test('dans la marge : 5 min sur 10', () => {
  const l = lectureRetard('aller', prevu, '2026-12-23T15:55:00Z', 10)
  assert.equal(l?.horsMarge, false)
  assert.match(l?.texte ?? '', /Dans la marge/)
})

test('hors marge : 15 min sur 10, 5 min après le début', () => {
  const l = lectureRetard('aller', prevu, '2026-12-23T16:05:00Z', 10)
  assert.equal(l?.horsMarge, true)
  assert.match(l?.texte ?? '', /environ 5 min après le début/)
})

test('marge absente : défaut de 10 min', () => {
  assert.equal(
    lectureRetard('aller', prevu, '2026-12-23T16:01:00Z', null)?.horsMarge,
    true,
  )
})

test('retour : attente à la sortie, jamais « hors marge »', () => {
  const l = lectureRetard('retour', prevu, '2026-12-23T16:10:00Z', 10)
  assert.equal(l?.horsMarge, false)
  assert.match(l?.texte ?? '', /attendra environ 20 min/)
})

test('heure égale ou en avance : rien à dire', () => {
  assert.equal(lectureRetard('aller', prevu, prevu, 10), null)
  assert.equal(lectureRetard('aller', prevu, '2026-12-23T15:40:00Z', 10), null)
})
