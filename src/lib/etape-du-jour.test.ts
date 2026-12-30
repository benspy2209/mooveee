// Lancer : npm test
// Parcours simplifié du 29/12, point 3 : le jour même, un seul grand bouton
// par enfant, qui change à chaque étape (à bord, puis remis).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { etapesDuJour } from './fiche-trajet.ts'
import type { Fiche, FicheEnfant, FicheEvenement } from './fiche-trajet.ts'

function fiche(
  enfants: Array<Partial<FicheEnfant>>,
  autre: Partial<Fiche> = {},
): Fiche {
  return {
    id: 't1',
    direction: 'aller',
    status: 'planifie',
    scheduled_at: '2027-01-04T13:09:00Z',
    origin_label: 'Domicile',
    destination_label: 'Tennis',
    meeting_point: 'Arrêt Chenois',
    driver_first_name: 'Marc',
    i_am_driver: true,
    driver_household: true,
    children: enfants.map((e, i) => ({
      child_id: `c${i + 1}`,
      first_name: null,
      mine: false,
      booster: null,
      custody: 'famille',
      ...e,
    })),
    agreements: [],
    events: [],
    ...autre,
  }
}

test('conducteur : un enfant d’une autre famille sans prénom reste « L’enfant »', () => {
  const [e] = etapesDuJour(fiche([{ first_name: null }]))
  assert.equal(e.kind, 'prise_en_charge')
  assert.equal(e.libelle, 'L’enfant est à bord')
})

test('conducteur : le prénom fourni par la base est repris', () => {
  const [e] = etapesDuJour(fiche([{ first_name: 'Emma' }]))
  assert.equal(e.libelle, 'Emma est à bord')
})

test('conducteur : après la prise en charge, le bouton devient « remis »', () => {
  const [e] = etapesDuJour(
    fiche([{ first_name: 'Emma', custody: 'conducteur' }]),
  )
  assert.equal(e.kind, 'remise_declaree')
  assert.equal(e.libelle, 'Emma est remis(e)')
})

test('remis : plus aucun bouton', () => {
  assert.deepEqual(
    etapesDuJour(fiche([{ first_name: 'Emma', custody: 'receveur' }])),
    [],
  )
})

test('famille aidée : confie puis confirme la remise de son enfant', () => {
  const autre = { i_am_driver: false, driver_household: false }
  const [a] = etapesDuJour(fiche([{ first_name: 'Emma', mine: true }], autre))
  assert.equal(a.kind, 'prise_en_charge')
  assert.equal(a.libelle, 'Emma est à bord')
  const [b] = etapesDuJour(
    fiche([{ first_name: 'Emma', mine: true, custody: 'conducteur' }], autre),
  )
  assert.equal(b.kind, 'remise_confirmee')
  assert.equal(b.libelle, 'Emma est remis(e)')
})

test('famille aidée : jamais de bouton pour l’enfant d’une autre famille', () => {
  const autre = { i_am_driver: false, driver_household: false }
  assert.deepEqual(etapesDuJour(fiche([{ first_name: null }], autre)), [])
})

test('enfant du conducteur : seulement l’arrivée, une fois', () => {
  const [e] = etapesDuJour(fiche([{ first_name: 'Léo', mine: true }]))
  assert.equal(e.kind, 'arrivee_finale')
  assert.equal(e.libelle, 'Léo est arrivé(e)')
  const arrivee: FicheEvenement = {
    id: 'e1',
    kind: 'arrivee_finale',
    child_id: 'c1',
    actor_first_name: 'Marc',
    occurred_at: '2027-01-04T13:30:00Z',
    eta: null,
    note: null,
    corrects: null,
    active: true,
  }
  assert.deepEqual(
    etapesDuJour(
      fiche([{ first_name: 'Léo', mine: true }], { events: [arrivee] }),
    ),
    [],
  )
})
