// Lot 9 (étape 2) : les huit images de la visite (PDF « Mooveee Visite
// application », 26/12). La famille des planches : Marc, Julie, Emma et
// leur cercle du club (personnages fictifs). Mouvements courts, en CSS
// (styles.css, bloc « visite ») : « Sans animations » et la préférence
// du téléphone les figent sur leur état final.

import { Bell, Check, Home, Sparkles } from 'lucide-react'

function Avatar({
  lettre,
  couleur,
  taille = 44,
  className = '',
  style,
}: {
  lettre: string
  couleur: string
  taille?: number
  className?: string
  style?: React.CSSProperties
}) {
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ${className}`}
      style={{
        width: taille,
        height: taille,
        background: couleur,
        fontSize: taille * 0.4,
        ...style,
      }}
    >
      {lettre}
    </span>
  )
}

const VERT = 'var(--valide)'
const TURQUOISE = 'var(--turquoise-deep)'
const SOLEIL = 'var(--soleil)'
const VIOLET = 'var(--violet)'
const CORAIL = '#f07b5c'

function Scene({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative mx-auto flex h-60 w-full max-w-sm items-center justify-center overflow-hidden rounded-[2rem] bg-[var(--carte)] shadow-[0_8px_30px_rgba(14,76,63,0.08)]">
      {children}
    </div>
  )
}

function Promesse() {
  return (
    <Scene>
      <svg
        viewBox="0 0 280 200"
        className="absolute inset-0 h-full w-full"
        aria-hidden
      >
        <path
          d="M60 140 C 110 60, 170 60, 220 140"
          fill="none"
          stroke="var(--bordure)"
          strokeWidth="4"
          strokeDasharray="2 10"
          strokeLinecap="round"
        />
        <g transform="translate(36 128)">
          <rect width="48" height="34" rx="6" fill="var(--menthe-forte)" />
          <path d="M-4 4 L24 -18 L52 4 Z" fill={VERT} />
        </g>
        <g transform="translate(196 128)">
          <rect width="48" height="34" rx="6" fill="var(--peche)" />
          <path d="M-4 4 L24 -18 L52 4 Z" fill={CORAIL} />
        </g>
        <g className="visite-voiture">
          <rect
            x="-16"
            y="-10"
            width="32"
            height="16"
            rx="6"
            fill={TURQUOISE}
          />
          <circle cx="-9" cy="7" r="4" fill="var(--forest)" />
          <circle cx="9" cy="7" r="4" fill="var(--forest)" />
        </g>
        <g className="visite-etincelle" transform="translate(226 96)">
          <path
            d="M0 -10 L3 -3 L10 0 L3 3 L0 10 L-3 3 L-10 0 L-3 -3 Z"
            fill={SOLEIL}
          />
        </g>
        <g
          className="visite-etincelle visite-d2"
          transform="translate(250 116)"
        >
          <path
            d="M0 -7 L2 -2 L7 0 L2 2 L0 7 L-2 2 L-7 0 L-2 -2 Z"
            fill={SOLEIL}
          />
        </g>
      </svg>
      <div className="absolute left-1/2 top-6 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-[var(--forest)] shadow-sm">
        <Avatar lettre="E" couleur={VIOLET} taille={26} />
        Emma part au tennis
      </div>
    </Scene>
  )
}

function Foyer() {
  const membres = [
    { l: 'M', nom: 'Marc', c: TURQUOISE, pos: 'left-8 top-10' },
    { l: 'J', nom: 'Julie', c: CORAIL, pos: 'right-8 top-10' },
    {
      l: 'M',
      nom: 'Mamie',
      c: VIOLET,
      pos: 'bottom-6 left-1/2 -translate-x-1/2',
    },
  ]
  return (
    <Scene>
      <span className="flex h-20 w-20 items-center justify-center rounded-3xl bg-[var(--menthe)]">
        <Home aria-hidden className="h-10 w-10 text-[var(--forest)]" />
      </span>
      {membres.map((m, i) => (
        <span
          key={m.nom}
          className={`visite-apparait visite-d${i + 1} absolute flex flex-col items-center gap-1 ${m.pos}`}
        >
          <Avatar lettre={m.l} couleur={m.c} />
          <span className="text-xs font-semibold text-[var(--forest)]">
            {m.nom}
          </span>
        </span>
      ))}
      <span className="visite-apparait visite-d4 absolute bottom-8 right-6 rounded-full border-[1.5px] border-dashed border-[var(--turquoise)] px-3 py-1 text-xs font-semibold text-[var(--turquoise-deep)]">
        + Inviter
      </span>
    </Scene>
  )
}

function Enfant() {
  return (
    <Scene>
      <div className="w-64 space-y-2">
        <div className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm">
          <Avatar lettre="E" couleur={VIOLET} />
          <div>
            <p className="font-bold text-[var(--forest)]">Emma</p>
            <span className="rounded-full bg-[var(--peche-douce)] px-2 py-0.5 text-xs text-[#b4452b]">
              rehausseur
            </span>
          </div>
        </div>
        <p className="visite-glisse visite-d1 rounded-xl bg-[var(--menthe)] px-3 py-2 text-sm font-semibold text-[var(--forest)]">
          Tennis · jeu. 16 h 30
        </p>
        <p className="visite-glisse visite-d2 rounded-xl bg-[var(--lavande)] px-3 py-2 text-sm font-semibold text-[var(--forest)]">
          Solfège · sam. 8 h
        </p>
        <p className="visite-apparait visite-d3 text-center text-sm font-bold text-[var(--valide)]">
          → 2 trajets créés chaque semaine
        </p>
      </div>
    </Scene>
  )
}

function Calendrier() {
  return (
    <Scene>
      <div className="w-64 space-y-2 text-sm">
        <p className="rounded-xl border-l-4 border-[var(--valide)] bg-[var(--menthe)] px-3 py-2 text-[var(--forest)]">
          <b>Lun.</b> Tennis aller · Julie conduit
        </p>
        <p className="rounded-xl border-l-4 border-[var(--soleil)] bg-[#fdf1d6] px-3 py-2 text-[var(--forest)]">
          <b>Jeu.</b> Tennis aller · demande en cours
        </p>
        <p className="visite-feu rounded-xl border-l-4 px-3 py-2 text-[var(--forest)]">
          <b>Sam.</b> Solfège ·{' '}
          <span className="inline-grid">
            <span className="visite-feu-avant [grid-area:1/1]">
              personne ne conduit
            </span>
            <span className="visite-feu-apres [grid-area:1/1]">
              Nadia conduit
            </span>
          </span>
        </p>
        <div className="flex justify-between pt-1 text-[11px] text-gray-600">
          <span className="flex items-center gap-1">
            <i className="h-2.5 w-2.5 rounded-full bg-[var(--valide)]" />{' '}
            quelqu’un conduit
          </span>
          <span className="flex items-center gap-1">
            <i className="h-2.5 w-2.5 rounded-full bg-[var(--soleil)]" /> on
            cherche
          </span>
          <span className="flex items-center gap-1">
            <i className="h-2.5 w-2.5 rounded-full bg-[#d9573a]" /> à organiser
          </span>
        </div>
      </div>
    </Scene>
  )
}

function Cercle() {
  const familles = [
    { l: 'S', nom: 'Sophie', c: CORAIL, x: 70, y: 50 },
    { l: 'T', nom: 'Thomas', c: TURQUOISE, x: 210, y: 50 },
    { l: 'N', nom: 'Nadia', c: SOLEIL, x: 70, y: 150 },
    { l: 'M', nom: 'Vous', c: VIOLET, x: 210, y: 150 },
  ]
  const liens = [
    [0, 1],
    [0, 2],
    [0, 3],
    [1, 3],
  ]
  return (
    <Scene>
      <svg
        viewBox="0 0 280 200"
        className="absolute inset-0 h-full w-full"
        aria-hidden
      >
        {liens.map(([a, b], i) => (
          <line
            key={`${a}-${b}`}
            x1={familles[a].x}
            y1={familles[a].y}
            x2={familles[b].x}
            y2={familles[b].y}
            stroke="var(--turquoise)"
            strokeWidth="3"
            strokeLinecap="round"
            className={`visite-lien visite-d${i + 1}`}
          />
        ))}
      </svg>
      {familles.map((f) => (
        <span
          key={f.nom}
          className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5"
          style={{
            left: `${(f.x / 280) * 100}%`,
            top: `${(f.y / 200) * 100}%`,
          }}
        >
          <Avatar lettre={f.l} couleur={f.c} taille={40} />
          <span className="text-xs font-semibold text-[var(--forest)]">
            {f.nom}
          </span>
        </span>
      ))}
      <span className="visite-apparait visite-d5 absolute bottom-3 right-4 rounded-full bg-[var(--menthe)] px-3 py-1 text-xs font-bold text-[var(--forest)]">
        Invité par Sophie
      </span>
    </Scene>
  )
}

function JourJ() {
  const etapes = [
    '16:32 Sophie a pris Emma en charge',
    '16:50 Emma est arrivée au club',
    '18:05 Thomas fait le retour',
  ]
  return (
    <Scene>
      <ol className="w-64 space-y-3">
        {etapes.map((e, i) => (
          <li
            key={e}
            className="flex items-center gap-3 text-sm text-[var(--forest)]"
          >
            <span
              className={`visite-coche visite-d${i + 1} flex h-7 w-7 shrink-0 items-center justify-center rounded-full`}
            >
              <Check
                aria-hidden
                className="h-4 w-4 text-white"
                strokeWidth={3}
              />
            </span>
            <span className={`visite-apparait visite-d${i + 1}`}>{e}</span>
          </li>
        ))}
      </ol>
    </Scene>
  )
}

function Alertes() {
  return (
    <Scene>
      <Bell
        aria-hidden
        className="visite-cloche h-16 w-16 text-[var(--soleil)]"
        strokeWidth={2.2}
      />
      <div className="visite-notif absolute left-1/2 top-4 w-64 -translate-x-1/2 rounded-2xl bg-white p-3 text-sm shadow-md">
        <p className="font-bold text-[var(--forest)]">Sophie propose 16 h 35</p>
        <p className="text-gray-600">Jeudi, tennis · à vous d’approuver</p>
      </div>
    </Scene>
  )
}

function Fin() {
  const confettis = [
    CORAIL,
    SOLEIL,
    TURQUOISE,
    VIOLET,
    VERT,
    CORAIL,
    SOLEIL,
    TURQUOISE,
  ]
  return (
    <Scene>
      {confettis.map((c, i) => (
        <span
          key={i}
          aria-hidden
          className={`visite-confetti visite-d${(i % 4) + 1} absolute top-0 h-2.5 w-1.5 rounded-sm`}
          style={{ left: `${10 + i * 11}%`, background: c }}
        />
      ))}
      <div className="flex flex-col items-center gap-3">
        <div className="flex -space-x-2">
          <Avatar
            lettre="M"
            couleur={TURQUOISE}
            className="ring-4 ring-[var(--carte)]"
          />
          <Avatar
            lettre="J"
            couleur={CORAIL}
            className="ring-4 ring-[var(--carte)]"
          />
          <Avatar
            lettre="E"
            couleur={VIOLET}
            className="ring-4 ring-[var(--carte)]"
          />
        </div>
        <p className="flex items-center gap-1.5 font-bold text-[var(--forest)]">
          <Sparkles aria-hidden className="h-4 w-4 text-[var(--soleil)]" />
          Votre foyer vous attend
        </p>
      </div>
    </Scene>
  )
}

export const SCENES = {
  promesse: Promesse,
  foyer: Foyer,
  enfant: Enfant,
  calendrier: Calendrier,
  cercle: Cercle,
  jourJ: JourJ,
  alertes: Alertes,
  fin: Fin,
}
export type SceneCle = keyof typeof SCENES
