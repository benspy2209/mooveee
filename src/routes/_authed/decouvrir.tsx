import { useState } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { marquerVisiteVue } from '@/lib/visite'
import { ILLUSTRATIONS } from '@/components/IllustrationsVisite'
import { ArrowRight } from 'lucide-react'
import { BoutonBas, Etiquette, TitreEcran } from '@/components/ui-mooveee'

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
      'Le club ou l’école forme un « cercle de confiance ». Vous y entrez avec un code ou un lien, vous acceptez le pacte, et un responsable valide votre arrivée.',
      'Tant que ce n’est pas fait, vous ne voyez aucun trajet des autres familles. C’est voulu.',
    ],
    lien: { to: '/hubs', label: 'Voir mes cercles' },
  },
  {
    illu: 'calendrier',
    titre: 'Le calendrier',
    texte: [
      'Vos trajets au jour, à la semaine ou au mois. Touchez un trajet pour dire qui conduit, offrir des places à d’autres familles ou le publier dans votre cercle.',
      'Vos lieux privés ne sont jamais montrés : pour les autres familles, votre domicile reste « Domicile ».',
    ],
    lien: { to: '/semaine', label: 'Ouvrir le calendrier' },
  },
  {
    illu: 'demander',
    titre: 'Demander et accorder une place',
    texte: [
      'Dans votre cercle, demandez une place sur un trajet publié. Une demande envoyée n’est pas une place obtenue : attendez l’accord du conducteur.',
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
    <main className="min-h-screen px-4 py-6">
      <div className="mx-auto w-full max-w-lg space-y-4">
        <div aria-live="polite">
          <Etiquette teinte="soleil">
            Étape {index + 1} sur {ETAPES.length}
          </Etiquette>
        </div>
        <div className="flex gap-1" aria-hidden>
          {ETAPES.map((e, i) => (
            <span
              key={e.titre}
              className="h-1.5 flex-1 rounded-full"
              style={{
                background:
                  i <= index ? 'var(--turquoise-deep)' : 'var(--bordure)',
              }}
            />
          ))}
        </div>

        <TitreEcran titre={etape.titre} />

        <div className="overflow-hidden rounded-3xl border-[1.5px] border-[var(--bordure)]">
          <Illustration />
        </div>

        <div className="space-y-3">
          {etape.texte.map((t) => (
            <p key={t} className="text-sm text-gray-700">
              {t}
            </p>
          ))}
        </div>

        {etape.lien && (
          <Link
            to={etape.lien.to}
            onClick={() => marquerVisiteVue()}
            className="flex items-center justify-between rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] px-4 py-3.5 font-bold text-[var(--turquoise-deep)] no-underline hover:border-[var(--turquoise)]"
          >
            {etape.lien.label}
            <ArrowRight aria-hidden className="h-5 w-5" />
          </Link>
        )}

        <div className="space-y-3 pt-4">
          <BoutonBas
            onClick={() => (derniere ? terminer() : setIndex(index + 1))}
          >
            {derniere ? 'Commencer' : 'Suivant'}
          </BoutonBas>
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
        </div>
      </div>
    </main>
  )
}
