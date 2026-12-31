// Lancer : npm test
// Lot E du 30/12 : une demande d'un cercle croise un de mes trajets
// réguliers si même jour, heure à ±30 min, même zone ou même lieu.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  croise,
  lundiDe,
  muralBruxelles,
  resumeJours,
  suggestionsSurMonChemin,
} from './trajets-reguliers.ts'
import type { DemandeCercle, TrajetRegulier } from './trajets-reguliers.ts'

const travail: TrajetRegulier = {
  id: 'r1',
  label: 'Travail',
  weekdays: [1, 2, 3, 4, 5],
  depart_time: '08:05:00',
  to_zone: 'Waterloo',
  to_place_label: null,
  seats: 2,
  only_week_of: null,
}

// Mardi 5 janvier 2027, 8 h 10 à Bruxelles (UTC+1).
const demande: DemandeCercle = {
  need_id: 'n1',
  scheduled_at: '2027-01-05T07:10:00Z',
  children_count: 1,
  place_label: 'TC Waterloo',
  meeting_point_label: null,
  departure_zone: null,
}

test('heure murale bruxelloise, été comme hiver', () => {
  assert.deepEqual(muralBruxelles('2027-01-05T07:10:00Z'), {
    date: '2027-01-05',
    isoJour: 2,
    minutes: 8 * 60 + 10,
  })
  assert.equal(muralBruxelles('2027-06-01T06:10:00Z').minutes, 8 * 60 + 10)
})

test('même jour, 5 min d écart, même zone : croise', () => {
  assert.equal(croise(travail, demande), 5)
})

test('le samedi : ne croise pas', () => {
  assert.equal(
    croise(travail, { ...demande, scheduled_at: '2027-01-09T07:10:00Z' }),
    null,
  )
})

test('plus de 30 min d écart : ne croise pas', () => {
  assert.equal(
    croise(travail, { ...demande, scheduled_at: '2027-01-05T08:00:00Z' }),
    null,
  )
})

test('autre zone : ne croise pas', () => {
  assert.equal(croise({ ...travail, to_zone: 'Uccle' }, demande), null)
})

test('accents et casse ignorés, lieu de l annuaire', () => {
  assert.equal(
    croise(
      { ...travail, to_zone: null, to_place_label: 'tc waterloo' },
      { ...demande, place_label: 'TC Wâterloo' },
    ),
    5,
  )
})

test('seulement cette semaine-là', () => {
  assert.equal(lundiDe('2027-01-05'), '2027-01-04')
  const unique = { ...travail, only_week_of: '2027-01-04' }
  assert.equal(croise(unique, demande), 5)
  assert.equal(
    croise(unique, { ...demande, scheduled_at: '2027-01-12T07:10:00Z' }),
    null,
  )
})

test('suggestions triées, avec macaron, sans prénom d enfant', () => {
  const s = suggestionsSurMonChemin([travail], [demande])
  assert.equal(s.length, 1)
  assert.equal(s[0].macaron.pct, 73)
  assert.ok(!('first_name' in s[0].demande))
})

test('résumé des jours', () => {
  assert.equal(resumeJours([5, 1, 2, 3, 4]), 'Du lundi au vendredi')
  assert.equal(resumeJours([1, 3]), 'Lun, Mer')
})
