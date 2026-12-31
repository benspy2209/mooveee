// Lancer : npm test
// Retour du 30/12 : macaron côté conducteur, fréquence des suggestions,
// « Personne pour l'instant », rappel d'invitation, message par cercle.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  detourMinutes,
  macaronConducteur,
  messageInvitation,
  personnePourLinstant,
  rappelInvitationPermis,
  suggestionPermise,
} from './aide-chemin.ts'

const club = { lat: 50.73, lng: 4.38 }
const depart = { lat: 50.75, lng: 4.38 }

test('pas de détour quand le rendez-vous est sur la ligne droite', () => {
  const milieu = { lat: 50.74, lng: 4.38 }
  assert.equal(detourMinutes(depart, milieu, club), 0)
})

test('détour inconnu sans départ', () => {
  assert.equal(detourMinutes(null, club, club), null)
})

test('macaron : rendez-vous au club, même heure, vert', () => {
  const m = macaronConducteur(
    {
      scheduledAt: '2027-01-04T13:30:00Z',
      rdv: club,
      childrenCount: 1,
      returnRequested: false,
    },
    {
      departIso: '2027-01-04T13:25:00Z',
      depart,
      destination: club,
      places: 2,
      couvreRetour: false,
    },
  )
  assert.equal(m.detourMin, 0)
  assert.equal(m.couleur, 'vert')
})

test('macaron : pas assez de places pèse', () => {
  const m = macaronConducteur(
    {
      scheduledAt: '2027-01-04T13:30:00Z',
      rdv: club,
      childrenCount: 3,
      returnRequested: false,
    },
    {
      departIso: null,
      depart: null,
      destination: null,
      places: 1,
      couvreRetour: false,
    },
  )
  assert.equal(m.placesRetour, 0)
  assert.equal(m.pct, 40)
  assert.equal(m.couleur, 'gris')
})

test('suggestions : jamais, jour, semaine', () => {
  const now = new Date('2027-01-10T10:00:00Z')
  assert.equal(suggestionPermise('jamais', null, now), false)
  assert.equal(
    suggestionPermise('jour', new Date('2027-01-09T09:00:00Z'), now),
    true,
  )
  assert.equal(
    suggestionPermise('semaine', new Date('2027-01-05T09:00:00Z'), now),
    false,
  )
  assert.equal(suggestionPermise('semaine', null, now), true)
})

test('personne pour l’instant : après 3 h', () => {
  const trajet = new Date('2027-01-12T14:00:00')
  assert.equal(
    personnePourLinstant(
      new Date('2027-01-10T09:00:00'),
      trajet,
      new Date('2027-01-10T11:00:00'),
    ),
    false,
  )
  assert.equal(
    personnePourLinstant(
      new Date('2027-01-10T09:00:00'),
      trajet,
      new Date('2027-01-10T12:30:00'),
    ),
    true,
  )
})

test('personne pour l’instant : la veille au soir', () => {
  const trajet = new Date('2027-01-12T08:00:00')
  assert.equal(
    personnePourLinstant(
      new Date('2027-01-11T17:30:00'),
      trajet,
      new Date('2027-01-11T18:30:00'),
    ),
    true,
  )
  assert.equal(
    personnePourLinstant(
      new Date('2027-01-11T18:20:00'),
      trajet,
      new Date('2027-01-11T18:30:00'),
    ),
    false,
  )
})

test('personne pour l’instant : jamais pour un trajet passé', () => {
  assert.equal(
    personnePourLinstant(
      new Date('2027-01-01T08:00:00'),
      new Date('2027-01-02T08:00:00'),
      new Date('2027-01-03T08:00:00'),
    ),
    false,
  )
})

test('rappel d’invitation : une fois par semaine, jamais si refusé', () => {
  const now = new Date('2027-01-10T10:00:00Z')
  assert.equal(rappelInvitationPermis(true, null, now), false)
  assert.equal(
    rappelInvitationPermis(false, new Date('2027-01-08T10:00:00Z'), now),
    false,
  )
  assert.equal(
    rappelInvitationPermis(false, new Date('2027-01-02T10:00:00Z'), now),
    true,
  )
})

test('message d’invitation : nom du cercle et lien, sans prénom ni adresse', () => {
  const m = messageInvitation(
    'ecole',
    'École du Clos',
    'https://x/rejoindre?code=AB',
  )
  assert.match(m, /École du Clos/)
  assert.match(m, /rejoindre\?code=AB$/)
  assert.doesNotMatch(m, /gratuit|prix|coût/i)
})

test('prochaine occurrence d’un trajet régulier', async () => {
  const { prochaineOccurrence } = await import('./aide-chemin.ts')
  // Mercredi 30 décembre 2026, 10 h 00.
  const now = { y: 2026, m: 12, d: 30, hh: 10, mm: 0 }
  assert.deepEqual(prochaineOccurrence([3], '17:30', now), {
    y: 2026,
    m: 12,
    d: 30,
    hh: 17,
    mm: 30,
  })
  assert.deepEqual(prochaineOccurrence([3], '08:05', now), {
    y: 2027,
    m: 1,
    d: 6,
    hh: 8,
    mm: 5,
  })
  assert.deepEqual(prochaineOccurrence([1, 2], '08:05:00', now), {
    y: 2027,
    m: 1,
    d: 4,
    hh: 8,
    mm: 5,
  })
  assert.equal(prochaineOccurrence([], '08:05', now), null)
})

test('trajet régulier le jour d’une demande', async () => {
  const { departRegulierLeJour } = await import('./aide-chemin.ts')
  // Mercredi 13 janvier 2027, 16 h 35 à Bruxelles (15 h 35 UTC).
  assert.deepEqual(
    departRegulierLeJour([3], '16:25:00', '2027-01-13T15:35:00Z'),
    { y: 2027, m: 1, d: 13, hh: 16, mm: 25 },
  )
  assert.equal(
    departRegulierLeJour([1, 2], '16:25', '2027-01-13T15:35:00Z'),
    null,
  )
})

test('macaron : le détour par les rues remplace l estimation', () => {
  const m = macaronConducteur(
    {
      scheduledAt: '2027-01-04T13:30:00Z',
      rdv: club,
      childrenCount: 1,
      returnRequested: false,
    },
    {
      departIso: null,
      depart,
      destination: club,
      places: 2,
      couvreRetour: false,
    },
    { minutes: 7.4, km: 2.36 },
  )
  assert.equal(m.detourMin, 7)
  assert.equal(m.detourKm, 2.4)
})
