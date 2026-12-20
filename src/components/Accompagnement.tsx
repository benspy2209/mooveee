import { useState } from 'react'
import { CalendarClock, HandHeart, Inbox, Search } from 'lucide-react'
import { prochaineEtape } from '@/lib/parcours'
import {
  BoutonBasLien,
  LigneCarte,
  LigneLien,
  TitreEcran,
} from '@/components/ui-mooveee'

import type { EtatParcours } from '@/lib/parcours'

// Accompagnement du parent en tête de la Semaine.
//
// Deux visages selon la situation, et un seul calcul derrière
// (`prochaineEtape`, dans lib/parcours) :
//
//  — configuration en cours : « Reprenons où vous en étiez », la
//    progression, l'étape qui manque et un seul bouton principal. Le
//    parent qui veut regarder sa semaine replie le bloc.
//  — tout est en place : un bonjour et le raccourci vers ce qu'il vient
//    probablement faire — examiner une demande reçue, sinon chercher
//    une place.
//
// Ce qui est VOLONTAIREMENT absent : score, série, badge, encouragement
// chiffré. L'interdit 5 proscrit tout score de contribution visible, et
// une barre de progression n'a sa place que sur la configuration, où
// elle mesure un formulaire, jamais sur l'entraide elle-même.
export interface TrajetACouvrir {
  id: string
  scheduled_at: string
  direction: 'aller' | 'retour'
  label: string | null
}

export function Accompagnement({
  etat,
  prenom,
  nbDemandesRecues,
  trajetACouvrir,
}: {
  etat: EtatParcours
  prenom: string | null
  nbDemandesRecues: number
  trajetACouvrir: TrajetACouvrir | null
}) {
  const [replie, setReplie] = useState(false)
  const etape = prochaineEtape(etat)

  if (etape.cle === 'pret') {
    return (
      <section className="space-y-3">
        <TitreEcran
          titre={prenom ? `Bonjour ${prenom}` : 'Bonjour'}
          sousTitre="Votre semaine, en un coup d'œil."
        />

        {/* Ce qui attend le parent, dans l'ordre où ça le concerne :
            d'abord ce qu'une autre famille lui demande, puis ce que son
            propre calendrier laisse en suspens. */}
        {nbDemandesRecues > 0 && (
          <LigneLien
            to="/demandes"
            icone={Inbox}
            teinte="menthe"
            actif
            titre={
              nbDemandesRecues === 1
                ? 'Une demande reçue'
                : `${nbDemandesRecues} demandes reçues`
            }
            sousTitre={
              nbDemandesRecues === 1
                ? 'Une famille de votre groupe cherche une place.'
                : 'Des familles de votre groupe cherchent une place.'
            }
            statut="info"
            libelleStatut="Examiner"
          />
        )}

        {trajetACouvrir && (
          <LigneCarte
            icone={CalendarClock}
            teinte="peche"
            titre={`${trajetACouvrir.label ?? 'Trajet'} · ${
              trajetACouvrir.direction === 'retour' ? 'retour' : 'aller'
            }`}
            sousTitre={`${formatQuand(trajetACouvrir.scheduled_at)} · ${
              trajetACouvrir.direction === 'retour'
                ? 'retour à organiser'
                : 'aller à organiser'
            }`}
            statut="alerte"
            libelleStatut="À organiser"
          />
        )}

        <div className="space-y-3">
          <LigneLien
            to="/hubs"
            icone={Search}
            teinte="menthe"
            titre="Chercher une place"
          />
          <LigneLien
            to="/activites"
            icone={HandHeart}
            teinte="soleil"
            titre="Proposer une place"
          />
        </div>
      </section>
    )
  }

  if (replie) {
    return (
      <button
        type="button"
        onClick={() => setReplie(false)}
        className="w-full rounded-2xl border-[1.5px] border-[var(--turquoise)] bg-[var(--menthe)] px-4 py-3 text-left text-sm text-[var(--forest)]"
      >
        <span className="font-bold">{etape.titre}</span>
        <span className="ml-2 text-[var(--turquoise-deep)]">
          Étape {etape.rang} sur {etape.total} · reprendre
        </span>
      </button>
    )
  }

  const pourcentage = Math.round(((etape.rang - 1) / etape.total) * 100)

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-3">
        <div
          className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bordure)]"
          role="progressbar"
          aria-valuenow={etape.rang}
          aria-valuemin={1}
          aria-valuemax={etape.total}
          aria-label="Progression de la configuration"
        >
          <div
            className="h-full rounded-full bg-[var(--turquoise)] transition-all"
            style={{ width: `${Math.max(pourcentage, 6)}%` }}
          />
        </div>
        <span className="shrink-0 text-xs font-medium text-gray-500">
          Étape {etape.rang} sur {etape.total}
        </span>
      </div>

      <TitreEcran
        titre={etape.rang === 1 ? 'Bienvenue' : 'Reprenons où vous en étiez'}
      />

      <LigneCarte
        actif
        icone={CalendarClock}
        teinte="blanc"
        titre={etape.titre}
        sousTitre={etape.detail}
        statut="info"
        libelleStatut="Étape en cours"
      />

      <div className="space-y-3">
        {etape.action ? (
          <BoutonBasLien to={etape.action.to}>
            {etape.action.libelle}
          </BoutonBasLien>
        ) : (
          // Étape qui ne dépend pas du parent : aucun bouton, sinon on
          // lui ferait croire qu'il peut accélérer une décision qui
          // appartient à une autre famille.
          <p className="rounded-2xl bg-[#fbe3a0] p-3 text-sm text-[var(--forest)]">
            Rien à faire de votre côté pour l'instant.
          </p>
        )}
        <button
          type="button"
          onClick={() => setReplie(true)}
          className="btn-ghost w-full px-4 py-3 text-sm"
        >
          Aller à ma semaine
        </button>
      </div>
    </section>
  )
}

// Heure locale belge : la base stocke en UTC, les parents lisent l'heure
// de leur montre (règle du projet sur le fuseau).
function formatQuand(iso: string): string {
  return new Date(iso).toLocaleString('fr-BE', {
    timeZone: 'Europe/Brussels',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  })
}
