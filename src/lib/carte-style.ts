// Lot C1 (retour du 30/12) : fond de carte OpenStreetMap aux couleurs
// Mooveee. Tuiles vectorielles OpenFreeMap (gratuites, sans clé, sans
// cookie ni suivi des visiteurs : https://openfreemap.org). Le style est
// défini UNE fois ici et s'applique partout (G6).
// Beige et vert des maquettes, rues blanches, grands axes jaune pâle, parcs
// vert clair, très peu d'étiquettes ; noms de rues lisibles en zoom proche.
// Attribution OpenStreetMap obligatoire (licence ODbL).
import type { StyleSpecification } from 'maplibre-gl'

export const SOURCE_OPENFREEMAP = 'https://tiles.openfreemap.org/planet'
export const GLYPHES_OPENFREEMAP =
  'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf'
export const ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">contributeurs OpenStreetMap</a>'

/** Code couleur fixe des épingles et des traits (C1.2). */
export const COULEURS_CARTE = {
  club: '#0e4c3f', // vert foncé : club / lieu d'activité
  rendezvous: '#f08a24', // orange : point de rendez-vous
  demande: '#e0453a', // rouge : demande
  moi: '#2d9e5a', // vert : moi / mon trajet
  horsChemin: '#9aa59f', // gris : hors de mon chemin
  regulier: '#2f6fd6', // bleu : mes trajets réguliers (pointillé)
} as const

interface Palette {
  fond: string
  zoneHabitee: string
  parc: string
  bois: string
  eau: string
  batiment: string
  rueMineure: string
  rueMajeure: string
  bordRue: string
  axe: string
  bordAxe: string
  texte: string
  halo: string
}

const CLAIR: Palette = {
  fond: '#fbf3e6',
  zoneHabitee: '#f5ead8',
  parc: '#d8eedd',
  bois: '#cfe6d2',
  eau: '#bfe0e3',
  batiment: '#efe2cf',
  rueMineure: '#ffffff',
  rueMajeure: '#ffffff',
  bordRue: '#e6d8c4',
  axe: '#fbe8a6',
  bordAxe: '#e9cf7a',
  texte: '#3d5a50',
  halo: '#fffcf6',
}

const SOMBRE: Palette = {
  fond: '#0f1a1e',
  zoneHabitee: '#14232a',
  parc: '#16302a',
  bois: '#163028',
  eau: '#0d2d3a',
  batiment: '#1a2a30',
  rueMineure: '#2a3b42',
  rueMajeure: '#34474e',
  bordRue: '#0b1417',
  axe: '#6b5a2a',
  bordAxe: '#3e3417',
  texte: '#cfe0da',
  halo: '#0f1a1e',
}

const LIGNE = [
  'match',
  ['geometry-type'],
  ['LineString', 'MultiLineString'],
  true,
  false,
]
const POLY = [
  'match',
  ['geometry-type'],
  ['Polygon', 'MultiPolygon'],
  true,
  false,
]
const NOM = [
  'coalesce',
  ['get', 'name:fr'],
  ['get', 'name:latin'],
  ['get', 'name'],
]

function classe(...c: string[]) {
  return ['match', ['get', 'class'], c, true, false]
}

export function styleMooveee(sombre = false): StyleSpecification {
  const p = sombre ? SOMBRE : CLAIR
  // Les expressions sont écrites en JSON brut : le typage fin de MapLibre
  // n'apporte rien ici et alourdirait chaque ligne.
  const couches: unknown[] = [
    { id: 'fond', type: 'background', paint: { 'background-color': p.fond } },
    {
      id: 'zone-habitee',
      type: 'fill',
      source: 'omt',
      'source-layer': 'landuse',
      filter: ['all', POLY, classe('residential', 'suburb', 'neighbourhood')],
      paint: { 'fill-color': p.zoneHabitee },
    },
    {
      id: 'bois',
      type: 'fill',
      source: 'omt',
      'source-layer': 'landcover',
      filter: ['all', POLY, classe('wood', 'grass', 'farmland')],
      paint: { 'fill-color': p.bois, 'fill-opacity': 0.6 },
    },
    {
      id: 'parc',
      type: 'fill',
      source: 'omt',
      'source-layer': 'park',
      filter: POLY,
      paint: { 'fill-color': p.parc },
    },
    {
      id: 'eau',
      type: 'fill',
      source: 'omt',
      'source-layer': 'water',
      filter: POLY,
      paint: { 'fill-color': p.eau },
    },
    {
      id: 'batiment',
      type: 'fill',
      source: 'omt',
      'source-layer': 'building',
      minzoom: 14,
      paint: { 'fill-color': p.batiment, 'fill-opacity': 0.8 },
    },
    {
      id: 'rue-mineure-bord',
      type: 'line',
      source: 'omt',
      'source-layer': 'transportation',
      minzoom: 12,
      filter: ['all', LIGNE, classe('minor', 'service')],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': p.bordRue,
        'line-width': [
          'interpolate',
          ['exponential', 1.5],
          ['zoom'],
          12,
          1.5,
          18,
          16,
        ],
      },
    },
    {
      id: 'rue-mineure',
      type: 'line',
      source: 'omt',
      'source-layer': 'transportation',
      minzoom: 12,
      filter: ['all', LIGNE, classe('minor', 'service')],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': p.rueMineure,
        'line-width': [
          'interpolate',
          ['exponential', 1.5],
          ['zoom'],
          12,
          0.8,
          18,
          13,
        ],
      },
    },
    {
      id: 'rue-majeure-bord',
      type: 'line',
      source: 'omt',
      'source-layer': 'transportation',
      minzoom: 9,
      filter: ['all', LIGNE, classe('secondary', 'tertiary')],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': p.bordRue,
        'line-width': [
          'interpolate',
          ['exponential', 1.4],
          ['zoom'],
          9,
          1.5,
          18,
          20,
        ],
      },
    },
    {
      id: 'rue-majeure',
      type: 'line',
      source: 'omt',
      'source-layer': 'transportation',
      minzoom: 9,
      filter: ['all', LIGNE, classe('secondary', 'tertiary')],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': p.rueMajeure,
        'line-width': [
          'interpolate',
          ['exponential', 1.4],
          ['zoom'],
          9,
          1,
          18,
          17,
        ],
      },
    },
    {
      id: 'axe-bord',
      type: 'line',
      source: 'omt',
      'source-layer': 'transportation',
      minzoom: 5,
      filter: ['all', LIGNE, classe('motorway', 'trunk', 'primary')],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': p.bordAxe,
        'line-width': [
          'interpolate',
          ['exponential', 1.4],
          ['zoom'],
          5,
          1,
          18,
          24,
        ],
      },
    },
    {
      id: 'axe',
      type: 'line',
      source: 'omt',
      'source-layer': 'transportation',
      minzoom: 5,
      filter: ['all', LIGNE, classe('motorway', 'trunk', 'primary')],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': p.axe,
        'line-width': [
          'interpolate',
          ['exponential', 1.4],
          ['zoom'],
          5,
          0.6,
          18,
          20,
        ],
      },
    },
    {
      id: 'nom-rue',
      type: 'symbol',
      source: 'omt',
      'source-layer': 'transportation_name',
      minzoom: 14,
      filter: LIGNE,
      layout: {
        'symbol-placement': 'line',
        'text-field': NOM,
        'text-font': ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 14, 11, 17, 14],
        'text-rotation-alignment': 'map',
      },
      paint: {
        'text-color': p.texte,
        'text-halo-color': p.halo,
        'text-halo-width': 1.6,
      },
    },
    {
      id: 'nom-localite',
      type: 'symbol',
      source: 'omt',
      'source-layer': 'place',
      minzoom: 9,
      maxzoom: 15,
      filter: classe('city', 'town', 'village'),
      layout: {
        'text-field': NOM,
        'text-font': ['Noto Sans Bold'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 9, 11, 14, 15],
        'text-max-width': 8,
      },
      paint: {
        'text-color': p.texte,
        'text-halo-color': p.halo,
        'text-halo-width': 2,
      },
    },
  ]
  return {
    version: 8,
    name: sombre ? 'Mooveee sombre' : 'Mooveee',
    glyphs: GLYPHES_OPENFREEMAP,
    sources: {
      omt: {
        type: 'vector',
        url: SOURCE_OPENFREEMAP,
        attribution: ATTRIBUTION,
      },
    },
    layers: couches as StyleSpecification['layers'],
  }
}
