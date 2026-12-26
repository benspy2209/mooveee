// Lancer : npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ceQuiVousAttend, prochaineActivite } from './accueil.ts'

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

// --- « Ce qui vous attend » ------------------------------------------

const jeudi10h = new Date('2027-01-14T09:00:00Z') // jeudi 10 h à Bruxelles
const trajet = (
  id: string,
  iso: string,
  statut: 'a_organiser' | 'confirme' | 'je_conduis' | 'aide_demandee',
) => ({
  id,
  scheduled_at: iso,
  direction: 'aller' as const,
  libelle: 'Tennis',
  statut,
})

test('une proposition à approuver passe avant tout le reste', () => {
  const r = ceQuiVousAttend({
    aApprouver: [
      {
        requestId: 'r1',
        scheduled_at: '2027-01-15T15:30:00Z',
        libelle: 'Tennis',
      },
    ],
    recues: [
      {
        requestId: 'r2',
        scheduled_at: '2027-01-14T15:30:00Z',
        libelle: 'Foot',
      },
    ],
    trajets: [trajet('t1', '2027-01-14T15:30:00Z', 'je_conduis')],
    maintenant: jeudi10h,
  })
  assert.equal(r.type, 'a_approuver')
})

test('puis une demande reçue, puis le trajet du jour, puis le trajet à organiser', () => {
  const recue = ceQuiVousAttend({
    aApprouver: [],
    recues: [
      {
        requestId: 'r2',
        scheduled_at: '2027-01-16T15:30:00Z',
        libelle: 'Foot',
      },
    ],
    trajets: [trajet('t1', '2027-01-14T15:30:00Z', 'je_conduis')],
    maintenant: jeudi10h,
  })
  assert.equal(recue.type, 'demande_recue')

  const jour = ceQuiVousAttend({
    aApprouver: [],
    recues: [],
    trajets: [
      trajet('t2', '2027-01-15T15:30:00Z', 'a_organiser'),
      trajet('t1', '2027-01-14T15:30:00Z', 'confirme'),
    ],
    maintenant: jeudi10h,
  })
  assert.equal(jour.type, 'aujourdhui')

  const organiser = ceQuiVousAttend({
    aApprouver: [],
    recues: [],
    trajets: [
      trajet('t3', '2027-01-20T15:30:00Z', 'a_organiser'),
      trajet('t2', '2027-01-15T15:30:00Z', 'a_organiser'),
      trajet('t4', '2027-01-15T07:00:00Z', 'aide_demandee'),
    ],
    maintenant: jeudi10h,
  })
  assert.equal(organiser.type === 'a_organiser' && organiser.trajet.id, 't2')
})

test('une demande sur un trajet passé ne remonte plus ; sinon rien à faire', () => {
  const r = ceQuiVousAttend({
    aApprouver: [
      {
        requestId: 'r1',
        scheduled_at: '2027-01-13T15:30:00Z',
        libelle: 'Tennis',
      },
    ],
    recues: [],
    trajets: [trajet('t1', '2027-01-13T15:30:00Z', 'a_organiser')],
    maintenant: jeudi10h,
  })
  assert.equal(r.type, 'rien')
})
