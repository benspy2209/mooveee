import { useState } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { marquerVisiteVue } from '@/lib/visite'
import { ILLUSTRATIONS } from '@/components/IllustrationsVisite'

// Visite de découverte dans l'application (docs/08, demandé avant le
// pilote). Sept écrans courts, chacun renvoie à l'endroit concerné. Elle
// est proposée une seule fois sur le calendrier, puis reste accessible
// depuis « Mon foyer ». Rien n'est enregistré côté serveur : la marque
// « déjà vue » vit dans le navigateur (lib/visite).

export const Route = createFileRoute('/_authed/decouvrir')({
  component: DecouvrirPage,
})

const ETAPES = [
  {
    illu: 'bienvenue',
    titre: 'Bienvenue sur Mooveee',
    texte: [
      'Mooveee aide les familles d’un même club ou d’une même école à partager les trajets des enfants.',
      'Rien ne se fait jamais à votre place : une famille propose, une autre demande, et c’est toujours le conducteur qui accepte.',
    ],
    lien: null,
  },
  {
    illu: 'foyer',
    titre: 'Votre foyer',
    texte: [
      'Le foyer, ce sont les adultes qui s’occupent des enfants. Invitez l’autre parent : il reçoit un lien personnel et rejoint le foyer lui-même.',
    ],
    lien: { to: '/foyer', label: 'Ouvrir mon foyer' },
  },
  {
    illu: 'enfants',
    titre: 'Vos enfants et leurs activités',
    texte: [
      'Un prénom suffit pour un enfant. Indiquez s’il utilise un rehausseur : c’est ce qui compte pour le conducteur.',
      'Ajoutez ensuite ses activités. Les trajets aller et retour se créent tout seuls, jusqu’à trois mois à l’avance.',
    ],
    lien: { to: '/activites', label: 'Ajouter une activité' },
  },
  {
    illu: 'hub',
    titre: 'Votre groupe de familles',
    texte: [
      'Le club ou l’école forme un « hub ». Vous y entrez avec un code ou un lien, vous acceptez le pacte, et un responsable valide votre arrivée.',
      'Tant que ce n’est pas fait, vous ne voyez aucun trajet des autres familles. C’est voulu.',
    ],
    lien: { to: '/hubs', label: 'Voir mes hubs' },
  },
  {
    illu: 'calendrier',
    titre: 'Le calendrier',
    texte: [
      'Vos trajets au jour, à la semaine ou au mois. Touchez un trajet pour dire qui conduit, offrir des places à d’autres familles ou le publier dans votre hub.',
      'Vos lieux privés ne sont jamais montrés : pour les autres familles, votre domicile reste « Domicile ».',
    ],
    lien: { to: '/semaine', label: 'Ouvrir le calendrier' },
  },
  {
    illu: 'demander',
    titre: 'Demander et accorder une place',
    texte: [
      'Dans votre hub, demandez une place sur un trajet publié. Une demande envoyée n’est pas une place obtenue : attendez l’accord du conducteur.',
      'Si vous demandez l’aller et le retour, ce sont deux demandes : le besoin n’est assuré que quand les deux sont acceptées.',
    ],
    lien: { to: '/demandes', label: 'Voir mes demandes' },
  },
  {
    illu: 'jour',
    titre: 'Le jour du trajet',
    texte: [
      'Le conducteur confirme chaque dépôt, une fois le trajet fait. Vous êtes prévenu dans la cloche, en haut de l’écran.',
      'Un problème ? Chaque trajet a un lien « Signaler un problème ». En cas d’urgence, appelez le 112 : Mooveee n’est pas un service d’urgence.',
    ],
    lien: null,
  },
] as const

function DecouvrirPage() {
  const [index, setIndex] = useState(0)
  const navigate = useNavigate()
  const etape = ETAPES[index]
  const Illustration = ILLUSTRATIONS[etape.illu]
  const derniere = index === ETAPES.length - 1

  function terminer() {
    marquerVisiteVue()
    void navigate({ to: '/semaine' })
  }

  return (
    <main className="flex min-h-screen items-start justify-center px-4 py-8">
      <div className="w-full max-w-sm island-shell rounded-3xl p-8">
        <p className="island-kicker" aria-live="polite">
          Étape {index + 1} sur {ETAPES.length}
        </p>
        <div className="mt-2 flex gap-1" aria-hidden>
          {ETAPES.map((e, i) => (
            <span
              key={e.titre}
              className="h-1 flex-1 rounded-full"
              style={{
                background: i <= index ? 'var(--lagoon-deep)' : '#e5e7eb',
              }}
            />
          ))}
        </div>

        <div className="mt-5 overflow-hidden rounded-2xl">
          <Illustration />
        </div>

        <h1 className="display-title mt-5 text-2xl font-semibold">
          {etape.titre}
        </h1>
        {etape.texte.map((t) => (
          <p key={t} className="mt-3 text-sm text-gray-700">
            {t}
          </p>
        ))}

        {etape.lien && (
          <Link
            to={etape.lien.to}
            onClick={() => marquerVisiteVue()}
            className="mt-4 inline-block text-sm font-medium text-teal-800 underline"
          >
            {etape.lien.label}
          </Link>
        )}

        <div className="mt-8 flex gap-3">
          {index > 0 ? (
            <button
              type="button"
              onClick={() => setIndex(index - 1)}
              className="w-full btn-ghost px-4 py-2 text-sm"
            >
              Précédent
            </button>
          ) : (
            <button
              type="button"
              onClick={terminer}
              className="w-full btn-ghost px-4 py-2 text-sm"
            >
              Passer
            </button>
          )}
          <button
            type="button"
            onClick={() => (derniere ? terminer() : setIndex(index + 1))}
            className="w-full btn-lagoon px-4 py-2.5 text-sm font-semibold"
          >
            {derniere ? 'Commencer' : 'Suivant'}
          </button>
        </div>
      </div>
    </main>
  )
}
