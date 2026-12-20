// Composants de l'identité visuelle de Stéphane (planches V3 et design C,
// décembre 2026). Un seul langage pour tous les écrans :
// - un titre d'écran et son sous-titre ;
// - des « lignes-cartes » : pastille avec icône, titre gras, sous-titre,
//   statut à droite (coche verte, horloge orange, « i » turquoise) ;
// - une carte vedette avec son étiquette posée sur le bord ;
// - une grande illustration ronde décorative ;
// - un gros bouton d'action en bas d'écran, avec ses traits jaunes.
// Les statuts sont toujours dits en texte (lecteur d'écran) : la couleur
// seule ne suffit jamais (planche 79).

import { Link } from '@tanstack/react-router'
import { ArrowRight, CircleCheck, Clock3, Info } from 'lucide-react'
import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export type Teinte =
  'peche' | 'menthe' | 'creme' | 'lavande' | 'soleil' | 'blanc'

const FOND_TEINTE: Record<Teinte, string> = {
  peche: 'bg-[var(--peche)] text-[#d9573a]',
  menthe: 'bg-[var(--menthe)] text-[var(--forest)]',
  creme: 'bg-[var(--peche-douce)] text-[var(--forest)]',
  lavande: 'bg-[var(--lavande)] text-[var(--violet)]',
  soleil: 'bg-[#fbe3a0] text-[var(--forest)]',
  blanc: 'bg-white text-[var(--forest)]',
}

/** Titre d'écran et sous-titre (« Mon compte / Coordonnées privées »). */
export function TitreEcran({
  titre,
  sousTitre,
  action,
}: {
  titre: ReactNode
  sousTitre?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h1 className="display-title text-3xl leading-tight">{titre}</h1>
        {sousTitre && <p className="mt-1 text-sm text-gray-600">{sousTitre}</p>}
      </div>
      {action}
    </div>
  )
}

/** Petit traits jaunes décoratifs des maquettes. */
export function Etincelles({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 20"
      className={`pointer-events-none h-5 w-6 ${className}`}
    >
      <g stroke="#f6b52e" strokeWidth="2.6" strokeLinecap="round">
        <path d="M4 9 2 3" />
        <path d="M10 10l5-6" />
        <path d="M12 16h8" />
      </g>
    </svg>
  )
}

/** Pastille ronde qui porte une icône ou une initiale. */
export function Pastille({
  icone: Icone,
  initiale,
  teinte = 'creme',
  taille = 'md',
}: {
  icone?: LucideIcon
  initiale?: string
  teinte?: Teinte
  taille?: 'sm' | 'md' | 'lg'
}) {
  const dim =
    taille === 'lg' ? 'h-16 w-16' : taille === 'sm' ? 'h-9 w-9' : 'h-12 w-12'
  const ico =
    taille === 'lg' ? 'h-8 w-8' : taille === 'sm' ? 'h-4 w-4' : 'h-6 w-6'
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full font-bold ${dim} ${FOND_TEINTE[teinte]}`}
    >
      {Icone ? <Icone className={ico} strokeWidth={1.9} /> : initiale}
    </span>
  )
}

/** Étiquette arrondie (« Prêt », « Cours à 17 h », « Prochaine activité »). */
export function Etiquette({
  children,
  teinte = 'menthe',
  className = '',
}: {
  children: ReactNode
  teinte?: 'menthe' | 'soleil' | 'peche' | 'lavande'
  className?: string
}) {
  const fond =
    teinte === 'soleil'
      ? 'bg-[#fbe3a0]'
      : teinte === 'peche'
        ? 'bg-[var(--peche)]'
        : teinte === 'lavande'
          ? 'bg-[var(--lavande)]'
          : 'bg-[var(--menthe-forte)]'
  return (
    <span
      className={`inline-block rounded-full px-3 py-0.5 text-xs font-semibold text-[var(--forest)] ${fond} ${className}`}
    >
      {children}
    </span>
  )
}

export type Statut = 'ok' | 'attente' | 'info' | 'alerte'

const STATUT: Record<
  Statut,
  { icone: LucideIcon; couleur: string; texte: string }
> = {
  ok: { icone: CircleCheck, couleur: 'text-[var(--valide)]', texte: 'fait' },
  attente: { icone: Clock3, couleur: 'text-[#e39a1c]', texte: 'en attente' },
  info: { icone: Info, couleur: 'text-[var(--turquoise)]', texte: 'à savoir' },
  alerte: { icone: Info, couleur: 'text-[#d9573a]', texte: 'à traiter' },
}

/** Icône de statut à droite d'une ligne, doublée d'un texte invisible. */
export function IconeStatut({
  statut,
  libelle,
}: {
  statut: Statut
  libelle?: string
}) {
  const s = STATUT[statut]
  const Icone = s.icone
  return (
    <span className={`shrink-0 ${s.couleur}`}>
      <Icone aria-hidden className="h-6 w-6" strokeWidth={2.2} />
      <span className="sr-only">{libelle ?? s.texte}</span>
    </span>
  )
}

/** Cible d'un lien : route, paramètres et recherche (typage souple). */
export type CibleLien = {
  to: string
  params?: Record<string, string>
  search?: Record<string, unknown>
}

type LigneProps = {
  icone?: LucideIcon
  initiale?: string
  teinte?: Teinte
  titre: ReactNode
  sousTitre?: ReactNode
  statut?: Statut
  libelleStatut?: string
  /** Ligne mise en avant (fond menthe, bord turquoise). */
  actif?: boolean
  droite?: ReactNode
  children?: ReactNode
}

function CorpsLigne({
  icone,
  initiale,
  teinte,
  titre,
  sousTitre,
  statut,
  libelleStatut,
  droite,
}: LigneProps) {
  return (
    <>
      {(icone || initiale) && (
        <Pastille icone={icone} initiale={initiale} teinte={teinte} />
      )}
      <span className="min-w-0 flex-1">
        <span className="block font-bold leading-snug text-[var(--forest)]">
          {titre}
        </span>
        {sousTitre && (
          <span className="mt-0.5 block text-sm text-gray-600">
            {sousTitre}
          </span>
        )}
      </span>
      {droite}
      {statut && <IconeStatut statut={statut} libelle={libelleStatut} />}
    </>
  )
}

function classeLigne(actif?: boolean) {
  return `flex w-full items-center gap-3 rounded-2xl border-[1.5px] px-4 py-3.5 text-left no-underline ${
    actif
      ? 'border-[var(--turquoise)] bg-[var(--menthe)]'
      : 'border-[var(--bordure)] bg-[var(--carte)]'
  }`
}

/** Ligne-carte statique (pas d'action). */
export function LigneCarte(props: LigneProps) {
  return (
    <div className={classeLigne(props.actif)}>
      <CorpsLigne {...props} />
      {props.children}
    </div>
  )
}

/** Ligne-carte cliquable vers une route. */
export function LigneLien({
  to,
  params,
  search,
  ...props
}: LigneProps & CibleLien) {
  return (
    <Link
      // Cible fournie par l'écran appelant ; le typage par route de
      // TanStack ne traverse pas un composant générique.
      to={to as never}
      params={params as never}
      search={search as never}
      className={`${classeLigne(props.actif)} hover:border-[var(--turquoise)]`}
    >
      <CorpsLigne {...props} />
    </Link>
  )
}

/** Ligne-carte bouton. */
export function LigneBouton({
  onClick,
  disabled,
  ...props
}: LigneProps & { onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`${classeLigne(props.actif)} hover:border-[var(--turquoise)] disabled:opacity-60`}
    >
      <CorpsLigne {...props} />
    </button>
  )
}

/** Carte vedette avec son étiquette posée sur le bord (accueil, fiche du jour). */
export function CarteVedette({
  etiquette,
  teinteEtiquette = 'soleil',
  children,
  className = '',
}: {
  etiquette?: ReactNode
  teinteEtiquette?: 'menthe' | 'soleil' | 'peche' | 'lavande'
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={`island-shell relative rounded-3xl p-5 ${etiquette ? 'mt-3 pt-7' : ''} ${className}`}
    >
      {etiquette && (
        <Etiquette
          teinte={teinteEtiquette}
          className="absolute -top-3 left-5 px-3.5 py-1 text-sm"
        >
          {etiquette}
        </Etiquette>
      )}
      <Etincelles className="absolute -top-3 right-4" />
      {children}
    </section>
  )
}

/** Grande illustration ronde décorative (bas d'écran dans les maquettes). */
export function Illustration({
  icone: Icone,
  teinte = 'soleil',
}: {
  icone: LucideIcon
  teinte?: 'soleil' | 'peche' | 'lavande' | 'menthe'
}) {
  const fond =
    teinte === 'peche'
      ? 'bg-[var(--peche)] text-[#d9573a]'
      : teinte === 'lavande'
        ? 'bg-[var(--lavande)] text-[var(--turquoise-deep)]'
        : teinte === 'menthe'
          ? 'bg-[var(--menthe)] text-[var(--forest)]'
          : 'bg-[#f6e7c1] text-[var(--forest)]'
  return (
    <div aria-hidden className="relative mx-auto my-6 h-40 w-40">
      <span className="absolute -left-3 top-2 h-5 w-5 rounded-full bg-[var(--soleil)]" />
      <span className="absolute -bottom-1 -right-3 h-10 w-10 rounded-full bg-[var(--menthe)]" />
      <Etincelles className="absolute -right-2 top-1 h-7 w-8" />
      <span
        className={`flex h-full w-full items-center justify-center rounded-full ${fond}`}
      >
        <Icone className="h-16 w-16" strokeWidth={1.6} />
      </span>
    </div>
  )
}

type BoutonBasProps = {
  icone?: LucideIcon
  children: ReactNode
  variante?: 'principal' | 'secondaire' | 'alerte'
}

function contenuBouton({ icone: Icone, children }: BoutonBasProps) {
  return (
    <>
      <span className="flex items-center gap-3">
        {Icone && <Icone aria-hidden className="h-6 w-6" strokeWidth={2.2} />}
        {children}
      </span>
      <ArrowRight aria-hidden className="h-5 w-5" />
    </>
  )
}

function classeBouton(variante: BoutonBasProps['variante']) {
  return `relative flex w-full items-center justify-between rounded-[20px] px-5 py-4 text-left text-base no-underline ${
    variante === 'secondaire'
      ? 'btn-ghost'
      : variante === 'alerte'
        ? 'bg-[#e8694a] font-bold text-white shadow-[0_4px_0_#b94c31]'
        : 'btn-lagoon'
  }`
}

/** Gros bouton d'action (« Créer mon foyer → »), lien vers une route. */
export function BoutonBasLien({
  to,
  params,
  search,
  variante = 'principal',
  ...props
}: BoutonBasProps & CibleLien) {
  return (
    <div className="relative">
      {variante === 'principal' && (
        <Etincelles className="absolute -top-4 left-12" />
      )}
      <Link
        to={to as never}
        params={params as never}
        search={search as never}
        className={classeBouton(variante)}
      >
        {contenuBouton(props)}
      </Link>
    </div>
  )
}

/** Gros bouton d'action, version bouton. */
export function BoutonBas({
  onClick,
  disabled,
  type = 'button',
  variante = 'principal',
  ...props
}: BoutonBasProps & {
  onClick?: () => void
  disabled?: boolean
  type?: 'button' | 'submit'
}) {
  return (
    <div className="relative">
      {variante === 'principal' && (
        <Etincelles className="absolute -top-4 left-12" />
      )}
      <button
        type={type}
        onClick={onClick}
        disabled={disabled}
        className={classeBouton(variante)}
      >
        {contenuBouton(props)}
      </button>
    </div>
  )
}
