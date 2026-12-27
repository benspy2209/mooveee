// Lot 10 (étape 2) : pictogrammes illustrés dans le style des planches V3
// (contour vert forêt épais, aplats turquoise et menthe, traits jaunes).
// Redessinés en SVG : aucune image externe. Un picto par action
// principale : trajet à organiser, je peux emmener, cercle, foyer, jour J,
// dépôt, Mooves.

const F = 'var(--forest)'
const T = 'var(--turquoise)'
const M = 'var(--menthe-forte)'
const S = 'var(--soleil)'
const C = '#f07b5c'
const B = '#ffffff'
const TRAIT = {
  stroke: F,
  strokeWidth: 3.5,
  strokeLinejoin: 'round',
  strokeLinecap: 'round',
} as const

function Svg({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className ?? 'h-10 w-10'}
      aria-hidden
      focusable="false"
    >
      {children}
    </svg>
  )
}

function Eclat({ x, y }: { x: number; y: number }) {
  return (
    <g stroke={S} strokeWidth="3" strokeLinecap="round">
      <path d={`M${x} ${y} l3 -5`} />
      <path d={`M${x + 5} ${y + 3} l5 -3`} />
    </g>
  )
}

export function PictoOrganiser({ className }: { className?: string }) {
  return (
    <Svg className={className}>
      <rect x="8" y="13" width="40" height="38" rx="6" fill={B} {...TRAIT} />
      <path d="M8 23 h40" {...TRAIT} />
      <path d="M18 9 v8 M38 9 v8" {...TRAIT} />
      <circle cx="46" cy="44" r="11" fill={C} {...TRAIT} />
      <path d="M46 38 v7" stroke={B} strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="46" cy="49.5" r="1.8" fill={B} />
      <Eclat x={50} y={12} />
    </Svg>
  )
}

function Voiture() {
  return (
    <>
      <path
        d="M8 40 l4 -12 a6 6 0 0 1 6 -4 h22 a6 6 0 0 1 5 3 l6 13 z"
        fill={T}
        {...TRAIT}
      />
      <rect x="5" y="38" width="50" height="11" rx="5" fill={T} {...TRAIT} />
      <path
        d="M17 29 h9 v8 h-12 z M31 29 h9 l4 8 h-13 z"
        fill={B}
        stroke={F}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <circle cx="17" cy="50" r="5" fill={F} />
      <circle cx="43" cy="50" r="5" fill={F} />
    </>
  )
}

export function PictoTrouver({ className }: { className?: string }) {
  return (
    <Svg className={className}>
      <Voiture />
      <Eclat x={50} y={14} />
    </Svg>
  )
}

export function PictoEmmener({ className }: { className?: string }) {
  return (
    <Svg className={className}>
      <Voiture />
      <circle cx="50" cy="20" r="10" fill={C} {...TRAIT} />
      <path
        d="M50 15 v10 M45 20 h10"
        stroke={B}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
    </Svg>
  )
}

export function PictoCercle({ className }: { className?: string }) {
  return (
    <Svg className={className}>
      <circle
        cx="32"
        cy="32"
        r="20"
        fill="none"
        stroke={T}
        strokeWidth="3"
        strokeDasharray="3 6"
        strokeLinecap="round"
      />
      <circle cx="32" cy="12" r="7" fill={S} {...TRAIT} />
      <circle cx="13" cy="44" r="7" fill={T} {...TRAIT} />
      <circle cx="51" cy="44" r="7" fill={C} {...TRAIT} />
      <circle cx="32" cy="34" r="5" fill={M} {...TRAIT} />
    </Svg>
  )
}

export function PictoFoyer({ className }: { className?: string }) {
  return (
    <Svg className={className}>
      <path d="M10 30 L32 11 L54 30" fill="none" {...TRAIT} />
      <path d="M15 27 v24 h34 v-24" fill={M} {...TRAIT} />
      <path
        d="M32 46 c-8 -5 -10 -9 -8 -12 c2 -3 6 -2 8 1 c2 -3 6 -4 8 -1 c2 3 0 7 -8 12 z"
        fill={C}
        stroke={F}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <Eclat x={48} y={12} />
    </Svg>
  )
}

export function PictoJourJ({ className }: { className?: string }) {
  return (
    <Svg className={className}>
      <path d="M14 54 V10" {...TRAIT} />
      <path d="M14 12 h28 l-6 8 l6 8 h-28 z" fill={T} {...TRAIT} />
      <circle cx="44" cy="44" r="11" fill={B} {...TRAIT} />
      <path d="M44 38 v6 l4 3" {...TRAIT} />
      <Eclat x={50} y={12} />
    </Svg>
  )
}

export function PictoDepot({ className }: { className?: string }) {
  return (
    <Svg className={className}>
      <path d="M10 28 L28 13 L46 28" fill="none" {...TRAIT} />
      <path d="M14 25 v25 h28 v-25" fill={M} {...TRAIT} />
      <rect x="23" y="35" width="10" height="15" rx="2" fill={B} {...TRAIT} />
      <circle cx="48" cy="44" r="10" fill={T} {...TRAIT} />
      <path
        d="M43.5 44 l3 3 l6 -6"
        stroke={B}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  )
}

export function PictoMooves({ className }: { className?: string }) {
  return (
    <Svg className={className}>
      <path
        d="M8 40 c6 -2 10 -1 14 2 l10 7 c2 2 0 5 -3 4 l-8 -4"
        fill="none"
        {...TRAIT}
      />
      <path d="M56 40 c-6 -2 -10 -1 -14 2 l-10 7" fill="none" {...TRAIT} />
      <path
        d="M32 33 c-11 -7 -13 -13 -10 -17 c3 -4 8 -3 10 1 c2 -4 7 -5 10 -1 c3 4 1 10 -10 17 z"
        fill={C}
        {...TRAIT}
      />
      <Eclat x={47} y={10} />
    </Svg>
  )
}

// Grand picto sur disque pastel, comme l'illustration centrale des
// planches (petit rond jaune, rond menthe, éclats).
export function IllustrationPicto({
  picto: P,
  teinte = 'bleu',
}: {
  picto: (p: { className?: string }) => React.ReactElement
  teinte?: 'bleu' | 'peche' | 'menthe' | 'lavande'
}) {
  const fond =
    teinte === 'peche'
      ? 'var(--peche)'
      : teinte === 'menthe'
        ? 'var(--menthe)'
        : teinte === 'lavande'
          ? 'var(--lavande)'
          : '#dbe9f6'
  return (
    <div aria-hidden className="relative mx-auto my-6 h-40 w-40">
      <span className="absolute -left-3 top-2 h-5 w-5 rounded-full bg-[var(--soleil)]" />
      <span className="absolute -bottom-1 -right-3 h-10 w-10 rounded-full bg-[var(--menthe)]" />
      <span
        className="flex h-full w-full items-center justify-center rounded-full"
        style={{ background: fond }}
      >
        <P className="h-24 w-24" />
      </span>
    </div>
  )
}
