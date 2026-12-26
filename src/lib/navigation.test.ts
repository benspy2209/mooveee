// Lancer : npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DELAI_RETOUR_ACCUEIL_MS,
  afficherFlecheRetour,
  doitRevenirAccueil,
  ongletActif,
} from './navigation.ts'

test('quatre onglets : chaque écran allume le bon', () => {
  assert.equal(ongletActif('/accueil'), 'accueil')
  assert.equal(ongletActif('/demandes'), 'accueil')
  assert.equal(ongletActif('/notifications'), 'accueil')
  assert.equal(ongletActif('/semaine'), 'calendrier')
  assert.equal(ongletActif('/trajet/abc'), 'calendrier')
  assert.equal(ongletActif('/hubs'), 'cercles')
  assert.equal(ongletActif('/demande/abc'), 'accueil')
  assert.equal(ongletActif('/foyer'), 'foyer')
  assert.equal(ongletActif('/equilibre'), 'foyer')
  assert.equal(ongletActif('/enfants'), 'foyer')
  assert.equal(ongletActif('/activites'), 'foyer')
})

test('flèche retour partout sauf sur l’accueil et le premier profil', () => {
  assert.equal(afficherFlecheRetour('/accueil'), false)
  assert.equal(afficherFlecheRetour('/bienvenue'), false)
  assert.equal(afficherFlecheRetour('/demandes'), true)
  assert.equal(afficherFlecheRetour('/trajet/abc'), true)
})

test('rouvrir l’app installée après une longue absence ramène à l’accueil', () => {
  const base = { standalone: true, pathname: '/demandes' }
  assert.equal(
    doitRevenirAccueil({ ...base, absenceMs: DELAI_RETOUR_ACCUEIL_MS }),
    true,
  )
  // Un aller-retour rapide vers WhatsApp ne fait pas perdre l'écran.
  assert.equal(doitRevenirAccueil({ ...base, absenceMs: 60_000 }), false)
  // Dans un onglet de navigateur, on ne touche à rien.
  assert.equal(
    doitRevenirAccueil({
      ...base,
      standalone: false,
      absenceMs: DELAI_RETOUR_ACCUEIL_MS * 2,
    }),
    false,
  )
  assert.equal(
    doitRevenirAccueil({
      standalone: true,
      pathname: '/accueil',
      absenceMs: DELAI_RETOUR_ACCUEIL_MS * 2,
    }),
    false,
  )
})
