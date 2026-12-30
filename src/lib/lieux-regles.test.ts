import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  adresseDeMaison,
  analyserRecherche,
  classerParGenre,
  distanceLisible,
  fusionnerSuggestions,
  pointsDuQuartier,
  siteValide,
} from './lieux-regles.ts'

test('numéro de maison refusé, repères acceptés', () => {
  for (const t of [
    'rue des Lilas 12',
    '12 rue des Lilas',
    'Rue des Lilas 12b, Waterloo',
    'Drève Richelle 3 bte 2',
    'Kerkstraat 14',
    'Chaussée de Bruxelles 200',
    'n° 5',
  ])
    assert.equal(adresseDeMaison(t), true, t)
  for (const t of [
    'Coin rue des Lilas et avenue des Tilleuls',
    'Rue du 11 novembre',
    'Place du 25 août',
    'Arrêt bus 41',
    "Parking de l'école",
    'TC Waterloo',
    'Kerkstraat',
    'Entrée du club',
  ])
    assert.equal(adresseDeMaison(t), false, t)
})

test('quartier : trois plus proches dans le rayon, le reste derrière Voir plus', () => {
  const p = (id: string, d: number | null) => ({
    id,
    distance_km: d,
    rayon_km: 3,
    is_default: false,
  })
  const { visibles, autres } = pointsDuQuartier([
    p('loin', 2.5),
    p('hors', 7),
    p('proche', 0.3),
    p('sans', null),
    p('moyen', 1.1),
  ])
  assert.deepEqual(
    visibles.map((x) => x.id),
    ['proche', 'moyen', 'loin'],
  )
  assert.deepEqual(
    autres.map((x) => x.id),
    ['sans', 'hors'],
  )
})

test('distance lisible', () => {
  assert.equal(distanceLisible(48), 'à 50 m')
  assert.equal(distanceLisible(1234), 'à 1,2 km')
})

test('annuaire Mooveee avant OpenStreetMap, sans doublon', () => {
  const annuaire = [
    { externalId: 'way:1', label: 'Waterloo Tennis', lat: 50.71, lng: 4.4 },
  ]
  const osm = [
    { externalId: 'way:1', label: 'Waterloo Tennis', lat: 50.71, lng: 4.4 },
    {
      externalId: 'node:2',
      label: 'waterloo tennis',
      lat: 50.7105,
      lng: 4.4005,
    },
    { externalId: 'node:3', label: 'Watducks', lat: 50.72, lng: 4.41 },
    { externalId: 'node:4', label: 'Waterloo Tennis', lat: 51.2, lng: 4.4 },
  ]
  const r = fusionnerSuggestions(annuaire, osm, 6)
  assert.deepEqual(
    r.map((s) => s.externalId),
    ['way:1', 'node:3', 'node:4'],
  )
  assert.equal(fusionnerSuggestions(annuaire, osm, 2).length, 2)
})

test('mot générique : genre de lieu et reste', () => {
  const cas: Array<[string, string | null, string]> = [
    ['piscine waterloo', 'piscine', 'waterloo'],
    ['Piscine Waterloo', 'piscine', 'Waterloo'],
    ['PISCINES de Waterloo', 'piscine', 'Waterloo'],
    ['Waterloo piscine', 'piscine', 'Waterloo'],
    ['école Saint-Joseph', 'ecole', 'Saint-Joseph'],
    ['Ecoles Braine', 'ecole', 'Braine'],
    ["école de musique d'Uccle", 'musique', 'Uccle'],
    ['académie de musique Waterloo', 'musique', 'Waterloo'],
    ['conservatoire Bruxelles', 'musique', 'Bruxelles'],
    ['salle de sport Rhode', 'salle_sport', 'Rhode'],
    ['hall omnisports Waterloo', 'salle_sport', 'Waterloo'],
    ['club de foot Genval', 'football', 'Genval'],
    ['club Waterloo', 'club', 'Waterloo'],
    ['stade Wavre', 'stade', 'Wavre'],
    ['tennis Lasne', 'tennis', 'Lasne'],
    ['bibliothèque Waterloo', 'bibliotheque', 'Waterloo'],
    ['scouts Waterloo', 'scouts', 'Waterloo'],
    ['piscine', 'piscine', ''],
    ['Nausicaa', null, 'Nausicaa'],
    ['Royal Waterloo Hockey Club', 'club', 'Royal Waterloo Hockey'],
    ['Watducks', null, 'Watducks'],
  ]
  for (const [saisie, genre, reste] of cas) {
    const r = analyserRecherche(saisie)
    assert.equal(r.genre?.code ?? null, genre, saisie)
    assert.equal(r.reste, reste, saisie)
  }
})

test('mot générique : tags Photon de la piscine', () => {
  const genre = analyserRecherche('piscine waterloo').genre
  assert.ok(genre)
  assert.deepEqual(genre.tagsForts, [
    'leisure:swimming_pool',
    'leisure:water_park',
  ])
  assert.deepEqual(genre.tagsLarges, ['leisure:sports_centre'])
  assert.equal(genre.typeParent, 'piscine')
})

test('classement par genre : commune tapée puis tag propre, ordre gardé', () => {
  const genre = analyserRecherche('piscine waterloo').genre
  assert.ok(genre)
  const liste = [
    {
      label: 'Piscine de Rixensart',
      municipality: 'Rixensart',
      categorie: 'leisure:swimming_pool',
    },
    {
      label: 'Hall Omnisports Waterloo',
      municipality: 'Waterloo',
      categorie: 'leisure:sports_centre',
    },
    {
      label: 'Nausicaa',
      municipality: 'Waterloo',
      categorie: 'leisure:sports_centre',
    },
    {
      label: 'Centre sportif',
      municipality: 'Braine-l’Alleud',
      categorie: 'leisure:sports_centre',
    },
  ]
  assert.deepEqual(
    classerParGenre(liste, genre, 'Waterloo').map((s) => s.label),
    [
      'Hall Omnisports Waterloo',
      'Nausicaa',
      'Piscine de Rixensart',
      'Centre sportif',
    ],
  )
})

test('site web : https seulement', () => {
  assert.equal(siteValide('https://www.nausicaa.be'), true)
  assert.equal(siteValide(' https://club.be/inscription '), true)
  assert.equal(siteValide('http://club.be'), false)
  assert.equal(siteValide('javascript:alert(1)'), false)
  assert.equal(siteValide('https://a b.be'), false)
})
