import { Link } from '@tanstack/react-router'
import { Check, PlayCircle } from 'lucide-react'
import { CarteVedette } from '@/components/ui-mooveee'
import { LienAssurance } from '@/components/Confiance'

// Lot 9 (étape 2) : démarrage guidé. Trois étapes cochées après
// l'inscription : mon enfant, son activité, un cercle (facultatif). Une
// seule action principale : la prochaine étape à faire. La visite
// illustrée reste à un appui.

export interface EtatDemarrage {
  enfant: boolean
  activite: boolean
  cercle: boolean
}

export function demarrageTermine(e: EtatDemarrage): boolean {
  return e.enfant && e.activite
}

const ETAPES = [
  {
    cle: 'enfant',
    titre: 'Mon enfant',
    texte: 'Son prénom, c’est tout.',
    to: '/enfants',
    bouton: 'Ajouter mon enfant',
  },
  {
    cle: 'activite',
    titre: 'Son activité',
    texte: 'Les trajets aller et retour se créent tout seuls.',
    to: '/activites',
    bouton: 'Ajouter son activité',
  },
  {
    cle: 'cercle',
    titre: 'Un cercle (facultatif)',
    texte: 'Les familles de confiance du club ou de l’école.',
    to: '/hubs',
    bouton: 'Rejoindre un cercle',
  },
] as const

export function DemarrageGuide({ etat }: { etat: EtatDemarrage }) {
  const prochaine = ETAPES.find((x) => !etat[x.cle])
  const faites = ETAPES.filter((x) => etat[x.cle]).length
  return (
    <CarteVedette
      etiquette={`Pour commencer · ${faites} sur 3`}
      teinteEtiquette="menthe"
    >
      <ol className="space-y-3">
        {ETAPES.map((x) => {
          const fait = etat[x.cle]
          return (
            <li key={x.cle} className="flex items-start gap-3">
              <span
                aria-hidden
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                  fait
                    ? 'bg-[var(--valide)] text-white'
                    : 'border-2 border-[var(--bordure)] bg-white'
                }`}
              >
                {fait && <Check className="h-4 w-4" strokeWidth={3} />}
              </span>
              <span>
                <span
                  className={`block font-bold ${fait ? 'text-gray-500 line-through' : 'text-gray-900'}`}
                >
                  {x.titre}
                  <span className="sr-only">
                    {fait ? ' : fait' : ' : à faire'}
                  </span>
                </span>
                {!fait && (
                  <span className="block text-sm text-gray-600">{x.texte}</span>
                )}
              </span>
            </li>
          )
        })}
      </ol>
      {prochaine && (
        <Link
          to={prochaine.to}
          className="mt-4 flex items-center justify-center btn-lagoon px-4 py-3 text-base font-semibold"
        >
          {prochaine.bouton}
        </Link>
      )}
      <div className="mt-4 space-y-2">
        <Link
          to="/decouvrir"
          className="flex items-center gap-2 text-sm font-semibold text-[var(--turquoise-deep)] underline"
        >
          <PlayCircle aria-hidden className="h-4 w-4" />
          Comment se passe un trajet partagé ?
        </Link>
        <LienAssurance />
      </div>
    </CarteVedette>
  )
}
