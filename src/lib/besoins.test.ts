// Lancer : npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { etatBesoin, regrouperBesoins } from './besoins.ts'

const d = (
  id: string,
  child: string,
  direction: 'aller' | 'retour' | null,
  jour: string | null,
  status:
    'en_attente' | 'en_discussion' | 'accepte' | 'refuse' | 'annule' | 'expire',
) => ({ id, child_id: child, direction, jour, status })

test('aller et retour du même enfant le même jour = un seul besoin', () => {
  const b = regrouperBesoins([
    d('1', 'leo', 'aller', '2026-12-14', 'accepte'),
    d('2', 'leo', 'retour', '2026-12-14', 'en_attente'),
  ])
  assert.equal(b.length, 1)
  assert.equal(b[0].demandes.length, 2)
})

test('un seul trajet sur deux obtenu : jamais affiché comme obtenu', () => {
  const [b] = regrouperBesoins([
    d('1', 'leo', 'aller', '2026-12-14', 'accepte'),
    d('2', 'leo', 'retour', '2026-12-14', 'en_attente'),
  ])
  assert.equal(etatBesoin(b).code, 'partiel')
  assert.equal(etatBesoin(b).obtenues, 1)
  assert.equal(etatBesoin(b).total, 2)
})

test('les deux acceptées : obtenu', () => {
  const [b] = regrouperBesoins([
    d('1', 'leo', 'aller', '2026-12-14', 'accepte'),
    d('2', 'leo', 'retour', '2026-12-14', 'accepte'),
  ])
  assert.equal(etatBesoin(b).code, 'obtenu')
})

test('un refus sur la moitié : il reste un trajet à trouver', () => {
  const [b] = regrouperBesoins([
    d('1', 'leo', 'aller', '2026-12-14', 'accepte'),
    d('2', 'leo', 'retour', '2026-12-14', 'refuse'),
  ])
  assert.equal(etatBesoin(b).code, 'a_trouver')
})

test('deux enfants ou deux jours : besoins séparés, demande isolée seule', () => {
  const b = regrouperBesoins([
    d('1', 'leo', 'aller', '2026-12-14', 'accepte'),
    d('2', 'mia', 'retour', '2026-12-14', 'accepte'),
    d('3', 'leo', 'retour', '2026-12-15', 'en_attente'),
  ])
  assert.equal(b.length, 3)
  assert.equal(etatBesoin(b[0]).code, 'obtenu')
})

test('trajet disparu du hub (direction inconnue) : jamais regroupé', () => {
  const b = regrouperBesoins([
    d('1', 'leo', null, null, 'en_attente'),
    d('2', 'leo', null, null, 'en_attente'),
  ])
  assert.equal(b.length, 2)
})

test('ordre conservé : le besoin apparaît à la place de sa première demande', () => {
  const b = regrouperBesoins([
    d('9', 'mia', 'aller', '2026-12-20', 'en_attente'),
    d('1', 'leo', 'retour', '2026-12-14', 'en_attente'),
    d('2', 'leo', 'aller', '2026-12-14', 'en_attente'),
  ])
  assert.deepEqual(
    b.map((x) => x.demandes.map((r) => r.id)),
    [['9'], ['2', '1']],
  )
})

test('une demande en discussion compte comme en cours, pas comme assurée', () => {
  const [b] = regrouperBesoins([
    d('1', 'leo', 'aller', '2026-12-14', 'accepte'),
    d('2', 'leo', 'retour', '2026-12-14', 'en_discussion'),
  ])
  assert.equal(etatBesoin(b).code, 'partiel')
})

test('expirée : il reste un trajet à trouver', () => {
  const [b] = regrouperBesoins([
    d('1', 'leo', 'aller', '2026-12-14', 'accepte'),
    d('2', 'leo', 'retour', '2026-12-14', 'expire'),
  ])
  assert.equal(etatBesoin(b).code, 'a_trouver')
})
