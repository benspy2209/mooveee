import { test } from 'node:test'
import assert from 'node:assert/strict'
import { feuTrajet, pireFeu, statutTrajet } from './parcours.ts'

const base = {
  annule: false,
  conducteurId: null,
  mesUserIds: ['u1'],
  publieAuHub: false,
  demandesEnAttente: 0,
}
const maintenant = new Date('2026-12-25T10:00:00Z')

test('trajet passé sans conducteur : « Passé », jamais « À organiser »', () => {
  assert.equal(
    statutTrajet({ ...base, scheduledAt: '2026-12-24T08:00:00Z', maintenant }),
    'passe',
  )
  assert.equal(
    statutTrajet({ ...base, scheduledAt: '2026-12-26T08:00:00Z', maintenant }),
    'a_organiser',
  )
})

// Lot 11 (étape 2) : trois couleurs. Vert, quelqu'un conduit ; orange, on
// cherche ; rouge, il manque quelqu'un.
test('feuTrajet : vert, orange, rouge, gris', () => {
  assert.equal(feuTrajet('je_conduis'), 'vert')
  assert.equal(feuTrajet('confirme'), 'vert')
  assert.equal(feuTrajet('aide_demandee'), 'orange')
  assert.equal(feuTrajet('attente_accord'), 'orange')
  assert.equal(feuTrajet('a_organiser'), 'rouge')
  assert.equal(feuTrajet('passe'), 'gris')
  assert.equal(feuTrajet('annule'), 'gris')
})

test('feuTrajet : les vacances ont leur teinte, distincte du passé', () => {
  assert.equal(feuTrajet('vacances'), 'vacances')
  assert.equal(pireFeu(['vacances', 'rouge']), 'rouge')
  assert.equal(pireFeu(['gris', 'vacances']), 'gris')
})

test('pireFeu : le rouge l’emporte, puis l’orange', () => {
  assert.equal(pireFeu(['vert', 'orange', 'rouge']), 'rouge')
  assert.equal(pireFeu(['vert', 'orange']), 'orange')
  assert.equal(pireFeu(['vert', 'gris']), 'vert')
  assert.equal(pireFeu([]), null)
})

// « Trouver quelqu'un » (0070) : recherche en cours et conducteur trouvé
// restent orange ; un trajet couvert par un conducteur d'un cercle est vert.
test('Trouver quelqu’un : recherche, conducteur trouvé, couvert par un autre', () => {
  const futur = { ...base, scheduledAt: '2026-12-26T08:00:00Z', maintenant }
  assert.equal(statutTrajet({ ...futur, besoin: 'recherche' }), 'aide_demandee')
  assert.equal(
    statutTrajet({ ...futur, besoin: 'trouve' }),
    'conducteur_trouve',
  )
  assert.equal(feuTrajet('conducteur_trouve'), 'orange')
  assert.equal(statutTrajet({ ...futur, couvertParAutre: true }), 'confirme')
  assert.equal(
    statutTrajet({ ...futur, couvertParAutre: true, annule: true }),
    'annule',
  )
})
