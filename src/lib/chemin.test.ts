// Lancer : npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evaluerPiste, phraseSimple, trierPistes } from './chemin.ts'

// Repères autour de Waterloo et Rhode-Saint-Genèse.
const RHODE_GARE = { lat: 50.746, lng: 4.358 }
const WATERLOO_CENTRE = { lat: 50.715, lng: 4.399 }
const TENNIS_ETANGS = { lat: 50.722, lng: 4.392 }
const WAVRE = { lat: 50.717, lng: 4.601 }
const H = '2027-01-06T15:30:00Z'
const plus = (min: number) =>
  new Date(Date.parse(H) + min * 60000).toISOString()

test('même destination, départ sur la route : piste valable', () => {
  const p = evaluerPiste(
    { depart: RHODE_GARE, arrivee: TENNIS_ETANGS, heure: H },
    { depart: RHODE_GARE, arrivee: WATERLOO_CENTRE, heure: plus(5) },
  )
  assert.equal(p.ok, true)
  assert.ok((p.detourMin ?? 99) <= 10)
  assert.equal(p.ecartMin, 5)
})

test('écart horaire au-delà de 30 min : exclu, quel que soit le détour', () => {
  const p = evaluerPiste(
    { depart: RHODE_GARE, arrivee: TENNIS_ETANGS, heure: H },
    { depart: RHODE_GARE, arrivee: TENNIS_ETANGS, heure: plus(45) },
  )
  assert.equal(p.ok, false)
  assert.equal(p.phrase, 'Horaire trop éloigné')
})

test('destination à Wavre : détour trop long', () => {
  const p = evaluerPiste(
    { depart: RHODE_GARE, arrivee: WAVRE, heure: H },
    { depart: RHODE_GARE, arrivee: TENNIS_ETANGS, heure: H },
  )
  assert.equal(p.ok, false)
})

test('départ du conducteur inconnu : on juge la fin du trajet', () => {
  const p = evaluerPiste(
    { depart: null, arrivee: TENNIS_ETANGS, heure: H },
    { depart: null, arrivee: WATERLOO_CENTRE, heure: plus(10) },
  )
  assert.equal(p.ok, true)
})

test('phrase simple', () => {
  assert.equal(phraseSimple(6, 5), '+6 min de détour · à 5 min de votre heure')
  assert.equal(phraseSimple(0, 0), 'Sans détour · à votre heure')
})

test('tri : les meilleures pistes d’abord, les exclues retirées', () => {
  const t = trierPistes([
    {
      id: 'a',
      piste: {
        ok: true,
        detourMin: 8,
        ecartMin: 0,
        tempsEnPlusMin: 0,
        phrase: '',
      },
    },
    {
      id: 'b',
      piste: {
        ok: false,
        detourMin: 1,
        ecartMin: 0,
        tempsEnPlusMin: 0,
        phrase: '',
      },
    },
    {
      id: 'c',
      piste: {
        ok: true,
        detourMin: 2,
        ecartMin: 6,
        tempsEnPlusMin: 0,
        phrase: '',
      },
    },
  ])
  assert.deepEqual(
    t.map((x) => x.id),
    ['c', 'a'],
  )
})
