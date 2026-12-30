import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  COULEURS_ENFANT,
  TEINTE_ENFANT,
  couleurEnfant,
  couleurProposee,
  couleursEnfants,
} from './couleur-enfant.ts'
import { COULEUR_FEU } from './parcours.ts'

const zoe = { id: '3f1c2a10-0000-4000-8000-000000000001', color: null }
const alice = { id: '9b7e4d22-0000-4000-8000-000000000002', color: null }
const leo = { id: 'c0ffee00-0000-4000-8000-000000000003', color: null }

test('la couleur enregistrée prime', () => {
  assert.equal(couleurEnfant({ ...zoe, color: 'brun' }), 'brun')
  assert.equal(couleurEnfant({ ...zoe, color: 'indigo' }, [alice]), 'indigo')
})

test('sans couleur : choix stable, le même à chaque appel', () => {
  const a = couleurEnfant(zoe)
  const b = couleurEnfant({ ...zoe })
  assert.equal(a, b)
  assert.ok(COULEURS_ENFANT.includes(a))
})

test('couleur inconnue en base : ignorée, repli sur le choix stable', () => {
  assert.equal(couleurEnfant({ ...zoe, color: 'vert' }), couleurEnfant(zoe))
})

test('fratrie : même résultat quel que soit l’ordre de la liste', () => {
  const m1 = couleursEnfants([zoe, alice, leo])
  const m2 = couleursEnfants([leo, zoe, alice])
  for (const e of [zoe, alice, leo]) assert.equal(m1.get(e.id), m2.get(e.id))
  assert.equal(couleurEnfant(alice, [zoe, alice, leo]), m1.get(alice.id))
})

test('fratrie : deux enfants sans couleur n’ont jamais la même', () => {
  const m = couleursEnfants([zoe, alice, leo])
  assert.equal(new Set(m.values()).size, 3)
})

test('fratrie : un choix stable évite la couleur enregistrée d’un frère', () => {
  const libre = couleurEnfant(zoe)
  const m = couleursEnfants([zoe, { ...alice, color: libre }])
  assert.equal(m.get(alice.id), libre)
  assert.notEqual(m.get(zoe.id), libre)
})

test('couleur proposée : la première libre de la fratrie', () => {
  assert.equal(couleurProposee([]), COULEURS_ENFANT[0])
  assert.equal(couleurProposee([{ ...zoe, color: 'violet' }]), 'magenta')
})

test('aucune couleur d’enfant ne reprend une couleur d’état de trajet', () => {
  const etats = new Set(
    Object.values(COULEUR_FEU).flatMap((c) => [
      c.bord.toLowerCase(),
      c.fond.toLowerCase(),
      c.texte.toLowerCase(),
    ]),
  )
  for (const t of Object.values(TEINTE_ENFANT)) {
    for (const v of [t.fort, t.fond, t.texte]) {
      assert.ok(!etats.has(v.toLowerCase()), `${v} est une couleur d’état`)
    }
  }
})
