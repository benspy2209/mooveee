import { createFileRoute } from '@tanstack/react-router'
import { ShieldCheck } from 'lucide-react'
import { TitreEcran } from '@/components/ui-mooveee'
import { ASSURANCE_VALIDEE } from '@/components/Confiance'

// Lot 8 (étape 2) : « Et si un accident arrivait ? ». Texte court en
// langage simple. Il DOIT être validé par le juriste avant sa mise en
// ligne : tant que ASSURANCE_VALIDEE est false, aucun lien n'y mène en
// production et l'écran affiche un bandeau de brouillon.

export const Route = createFileRoute('/_authed/assurance')({
  component: Assurance,
})

const BLOCS: Array<{ titre: string; texte: string }> = [
  {
    titre: 'Les passagers sont couverts',
    texte:
      'En Belgique, toute voiture qui roule a une assurance responsabilité civile obligatoire. Elle indemnise les blessures des passagers, enfants compris, même quand le conducteur n’est pas en tort.',
  },
  {
    titre: 'Rien à souscrire en plus',
    texte:
      'Le conducteur n’a pas besoin d’une assurance particulière pour emmener l’enfant d’une autre famille. Aucun argent ne passe entre les familles sur Mooveee.',
  },
  {
    titre: 'Le siège enfant',
    texte:
      'Un enfant de moins de 1,35 m voyage dans un siège ou sur un rehausseur adapté. Mooveee le demande à chaque réservation et refuse la réservation tant que personne ne fournit le rehausseur.',
  },
  {
    titre: 'Si un accident arrive',
    texte:
      'Appelez le 112 si quelqu’un est blessé. Prévenez la famille de l’enfant avec le numéro d’urgence de la fiche du trajet. Remplissez le constat avec l’autre conducteur, puis signalez l’incident dans Mooveee : une personne le traite, jamais un automate.',
  },
]

function Assurance() {
  return (
    <main className="min-h-screen px-4 py-8">
      <div className="mx-auto w-full max-w-lg space-y-4">
        <TitreEcran titre="Et si un accident arrivait ?" />
        {!ASSURANCE_VALIDEE && (
          <p
            role="note"
            className="rounded-2xl bg-amber-100 p-3 text-sm font-semibold text-amber-900"
          >
            Brouillon : texte en attente de validation par le juriste. Ne pas
            diffuser.
          </p>
        )}
        {BLOCS.map((b) => (
          <section
            key={b.titre}
            className="rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 text-sm"
          >
            <h2 className="flex items-center gap-2 font-bold text-[var(--forest)]">
              <ShieldCheck aria-hidden className="h-5 w-5" />
              {b.titre}
            </h2>
            <p className="mt-1 text-gray-700">{b.texte}</p>
          </section>
        ))}
      </div>
    </main>
  )
}
