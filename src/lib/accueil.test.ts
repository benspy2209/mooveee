// Lancer : npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { prochaineActivite } from './accueil.ts'

const t = (
  id: string,
  activity: string | null,
  direction: 'aller' | 'retour',
  at: string,
  status = 'non_couvert',
) => ({ id, activity_id: activity, direction, scheduled_at: at, status })

const maintenant = new Date('2026-12-20T10:00:00Z')

test('prend la prochaine activité et réunit son aller et son retour du même jour', () => {
  const p = prochaineActivite(
    [
      t('r1', 'tennis', 'retour', '2026-12-23T17:05:00Z'),
      t('a1', 'tennis', 'aller', '2026-12-23T15:50:00Z'),
      t('a2', 'tennis', 'aller', '2026-12-30T15:50:00Z'),
      t('a3', 'danse', 'aller', '2026-12-26T08:30:00Z'),
    ],
    maintenant,
  )
  assert.equal(p?.activityId, 'tennis')
  assert.equal(p?.aller?.id, 'a1')
  assert.equal(p?.retour?.id, 'r1')
})

test('ignore les trajets passés, annulés et sans activité', () => {
  const p = prochaineActivite(
    [
      t('passe', 'tennis', 'aller', '2026-12-19T15:50:00Z'),
      t('annule', 'tennis', 'aller', '2026-12-21T15:50:00Z', 'annule'),
      t('manuel', null, 'aller', '2026-12-21T16:00:00Z'),
      t('ok', 'danse', 'retour', '2026-12-22T11:00:00Z'),
    ],
    maintenant,
  )
  assert.equal(p?.activityId, 'danse')
  assert.equal(p?.aller, null)
  assert.equal(p?.retour?.id, 'ok')
})

test('un retour déjà commencé garde son aller passé du même jour', () => {
  // Aller parti à 10 h 30 : l'activité est en cours, son retour reste la
  // prochaine chose à organiser, et l'aller s'affiche encore.
  const p = prochaineActivite(
    [
      t('a', 'judo', 'aller', '2026-12-20T09:30:00Z'),
      t('r', 'judo', 'retour', '2026-12-20T11:00:00Z'),
    ],
    maintenant,
  )
  assert.equal(p?.retour?.id, 'r')
  assert.equal(p?.aller?.id, 'a')
})

test('aucun trajet à venir : null', () => {
  assert.equal(prochaineActivite([], maintenant), null)
})

test('le jour est calculé en heure de Bruxelles, pas en UTC', () => {
  // 23 h 30 à Bruxelles le 22/12 = 22 h 30 UTC ; retour à 00 h 10 le 23
  // (23 h 10 UTC le 22) : deux jours bruxellois différents.
  const p = prochaineActivite(
    [
      t('a', 'stage', 'aller', '2026-12-22T22:30:00Z'),
      t('r', 'stage', 'retour', '2026-12-22T23:10:00Z'),
    ],
    maintenant,
  )
  assert.equal(p?.aller?.id, 'a')
  assert.equal(p?.retour, null)
})
