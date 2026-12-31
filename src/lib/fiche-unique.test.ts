// Lancer : npm test
// Retour complet du 30/12 : B6 (pas d'« arrivé » sans conducteur ni en
// vacances), A3 (itinéraire par coordonnées), A6 (date complète), G3
// (remise faite, par qui, à quelle heure).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  dateTrajet,
  etapesDuJour,
  liensItineraire,
  remisesFaites,
} from './fiche-trajet.ts'
import type { Fiche, FicheEvenement } from './fiche-trajet.ts'

function fiche(autre: Partial<Fiche> = {}): Fiche {
  return {
    id: 't1',
    direction: 'aller',
    status: 'planifie',
    scheduled_at: '2027-01-04T13:09:00Z',
    origin_label: 'Domicile',
    destination_label: 'Tennis',
    meeting_point: null,
    driver_first_name: null,
    i_am_driver: false,
    driver_household: true,
    children: [
      {
        child_id: 'c1',
        first_name: 'Zoé',
        mine: true,
        booster: null,
        custody: 'famille',
      },
    ],
    agreements: [],
    events: [],
    ...autre,
  }
}

function evt(e: Partial<FicheEvenement>): FicheEvenement {
  return {
    id: 'e',
    kind: 'remise_declaree',
    child_id: 'c1',
    actor_first_name: 'Julie',
    occurred_at: '2027-01-04T16:21:00Z',
    eta: null,
    note: null,
    corrects: null,
    active: true,
    ...e,
  }
}

test('B6 : sans conducteur, jamais « Zoé est arrivé(e) »', () => {
  assert.deepEqual(etapesDuJour(fiche()), [])
})

test('B6 : avec conducteur du foyer, l’arrivée reste possible', () => {
  const [e] = etapesDuJour(
    fiche({ driver_first_name: 'Marc', i_am_driver: true }),
  )
  assert.equal(e.kind, 'arrivee_finale')
})

test('B6 : un jour de vacances n’a aucune étape', () => {
  assert.deepEqual(
    etapesDuJour(fiche({ driver_first_name: 'Marc', i_am_driver: true }), {
      vacances: true,
    }),
    [],
  )
})

test('A6 : date complète, heure en « 14 h 09 »', () => {
  assert.equal(dateTrajet('2027-01-04T13:09:00Z'), 'Lundi 4 janvier · 14 h 09')
})

test('A3 : coordonnées, jamais le nom du lieu dans la destination', () => {
  const l = liensItineraire(50.7, 4.4, 'Parking du club')
  assert.ok(l)
  assert.equal(
    l.google,
    'https://www.google.com/maps/dir/?api=1&destination=50.7,4.4',
  )
  assert.ok(l.waze.includes('ll=50.7,4.4'))
  assert.ok(l.geo.startsWith('geo:50.7,4.4'))
})

test('A3 : sans coordonnées, pas de bouton', () => {
  assert.equal(liensItineraire(null, 4.4), null)
  assert.equal(liensItineraire('', ''), null)
})

test('G3 : remise déclarée par le conducteur, nommé, avec l’heure', () => {
  const r = remisesFaites(
    fiche({
      driver_household: false,
      events: [
        evt({}),
        evt({ id: 'e2', kind: 'remise_confirmee', actor_first_name: 'Marc' }),
      ],
    }),
  )
  assert.equal(r.length, 1)
  assert.equal(r[0].prenom, 'Zoé')
  assert.equal(r[0].par, 'Julie')
})

test('G3 : remise corrigée (inactive) = pas de remise', () => {
  assert.deepEqual(
    remisesFaites(fiche({ events: [evt({ active: false })] })),
    [],
  )
})
