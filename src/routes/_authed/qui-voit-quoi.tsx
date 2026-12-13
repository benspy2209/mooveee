import { Link, createFileRoute } from '@tanstack/react-router'

// Planche 08 : expliquer, sans jargon, qui voit chaque donnée et quand le
// partage s'arrête. Ce texte décrit ce que la base applique réellement
// (RLS, hub_trips_view, trip_day_sheet) : à tenir à jour avec le code.
// Ce n'est PAS la politique de confidentialité, qui reste à rédiger avec
// l'avocate.

export const Route = createFileRoute('/_authed/qui-voit-quoi')({
  component: QuiVoitQuoi,
})

const LIGNES: Array<{ quoi: string; qui: string; quand: string }> = [
  {
    quoi: 'Vos enfants (prénom, année, photo)',
    qui: 'Les adultes de votre foyer.',
    quand:
      'Le prénom est montré au conducteur seulement quand une place est réservée, pour le trajet concerné. La photo n’est jamais partagée hors du foyer.',
  },
  {
    quoi: 'Votre calendrier et vos activités',
    qui: 'Les adultes de votre foyer.',
    quand:
      'Jamais publié en entier. Seuls les trajets que vous publiez vous-même dans un hub sont visibles de ce hub.',
  },
  {
    quoi: 'Un trajet publié dans un hub',
    qui: 'Les familles validées de ce hub.',
    quand:
      'Elles voient le jour, l’heure, le départ et l’arrivée en libellés, les places, votre prénom et le nombre d’enfants. Jamais votre adresse, les prénoms des enfants ni vos notes.',
  },
  {
    quoi: 'Votre domicile',
    qui: 'Personne.',
    quand:
      'Il reste le mot « Domicile ». Aucune adresse ni position n’est enregistrée pour un domicile.',
  },
  {
    quoi: 'La discussion et la proposition d’un trajet',
    qui: 'Les deux familles concernées, et elles seules.',
    quand: 'Elles restent attachées à la demande. Le hub ne les voit pas.',
  },
  {
    quoi: 'Le jour du trajet (prise en charge, remise, retard)',
    qui: 'Le conducteur et les familles des enfants à bord.',
    quand:
      'Chaque ligne est attribuée à la personne qui l’a déclarée et n’est jamais effacée. Aucune position GPS n’est suivie.',
  },
  {
    quoi: 'Votre équilibre d’entraide',
    qui: 'Votre foyer uniquement.',
    quand: 'Aucune autre famille ne le voit, nulle part.',
  },
  {
    quoi: 'Un blocage ou une suspension',
    qui: 'Le foyer qui bloque ; les responsables du hub pour une suspension.',
    quand: 'La personne concernée n’en est pas informée par l’application.',
  },
  {
    quoi: 'Un signalement',
    qui: 'Vous et l’équipe Mooveee.',
    quand: 'Il est lu par une personne. Rien n’est décidé automatiquement.',
  },
]

function QuiVoitQuoi() {
  return (
    <main className="min-h-screen px-4 py-8">
      <div className="mx-auto w-full max-w-lg island-shell rounded-3xl p-8">
        <h1 className="display-title text-2xl font-semibold">Qui voit quoi</h1>
        <p className="mt-2 text-sm text-gray-600">
          Ce que chaque personne peut voir de vos informations, et à quel moment
          le partage commence ou s’arrête.
        </p>
        <dl className="mt-6 space-y-5">
          {LIGNES.map((l) => (
            <div key={l.quoi}>
              <dt className="text-sm font-semibold text-gray-900">{l.quoi}</dt>
              <dd className="mt-1 text-sm text-gray-700">
                <span className="font-medium">Qui : </span>
                {l.qui}
              </dd>
              <dd className="mt-0.5 text-sm text-gray-600">{l.quand}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-sm">
          Vous pouvez retirer le consentement photo d’un enfant depuis{' '}
          <Link to="/enfants" className="underline">
            Les enfants
          </Link>
          , révoquer un adulte autorisé, quitter un hub ou demander la
          suppression de votre compte depuis{' '}
          <Link
            to="/signaler"
            search={{ trajet: undefined }}
            className="underline"
          >
            Signaler un problème
          </Link>
          .
        </p>
      </div>
    </main>
  )
}
