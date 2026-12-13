// Petites illustrations de la visite de découverte (/decouvrir).
// Dessinées en SVG dans le code : aucune image externe, aucune photo,
// aucun visage d'enfant, rien à charger hors ligne. Couleurs = jetons de
// la charte (styles.css), donc le mode sombre suit tout seul.

const C = {
  encre: 'var(--sea-ink)',
  doux: 'var(--sea-ink-soft)',
  lagon: 'var(--lagoon)',
  lagonFonce: 'var(--lagoon-deep)',
  palme: 'var(--palm)',
  sable: 'var(--sand)',
  ecume: 'var(--foam)',
}

function Cadre({ children }: { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 240 140"
      className="h-auto w-full"
      aria-hidden
      focusable="false"
    >
      <rect x="0" y="0" width="240" height="140" rx="18" fill={C.sable} />
      {children}
    </svg>
  )
}

function Maison({ x, y, couleur }: { x: number; y: number; couleur: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 22 L22 4 L44 22 Z" fill={couleur} />
      <rect
        x="6"
        y="22"
        width="32"
        height="26"
        rx="3"
        fill={C.ecume}
        stroke={couleur}
        strokeWidth="2.5"
      />
      <rect x="18" y="32" width="9" height="16" rx="2" fill={couleur} />
    </g>
  )
}

function Voiture({ x, y, couleur }: { x: number; y: number; couleur: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d="M4 18 L12 6 Q14 3 18 3 L38 3 Q42 3 44 6 L52 18 Z"
        fill={couleur}
      />
      <rect x="0" y="16" width="56" height="14" rx="5" fill={couleur} />
      <rect x="15" y="7" width="11" height="9" rx="2" fill={C.ecume} />
      <rect x="30" y="7" width="11" height="9" rx="2" fill={C.ecume} />
      <circle cx="13" cy="31" r="6" fill={C.encre} />
      <circle cx="43" cy="31" r="6" fill={C.encre} />
      <circle cx="13" cy="31" r="2.2" fill={C.ecume} />
      <circle cx="43" cy="31" r="2.2" fill={C.ecume} />
    </g>
  )
}

// Silhouette sans visage : tête + buste.
function Personne({
  x,
  y,
  echelle = 1,
  couleur,
}: {
  x: number
  y: number
  echelle?: number
  couleur: string
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${echelle})`}>
      <circle cx="10" cy="7" r="7" fill={couleur} />
      <path d="M0 34 Q0 17 10 17 Q20 17 20 34 Z" fill={couleur} />
    </g>
  )
}

function Coche({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cx="12" cy="12" r="12" fill={C.palme} />
      <path
        d="M6.5 12.5 L10.5 16.5 L17.5 8.5"
        fill="none"
        stroke={C.ecume}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  )
}

function Chemin({ d }: { d: string }) {
  return (
    <path
      d={d}
      fill="none"
      stroke={C.lagonFonce}
      strokeWidth="3"
      strokeDasharray="2 7"
      strokeLinecap="round"
    />
  )
}

// 1. Bienvenue : deux maisons, une voiture qui fait le lien.
function Bienvenue() {
  return (
    <Cadre>
      <Chemin d="M62 98 Q120 60 178 98" />
      <Maison x={20} y={60} couleur={C.lagonFonce} />
      <Maison x={176} y={60} couleur={C.palme} />
      <Voiture x={92} y={48} couleur={C.lagon} />
    </Cadre>
  )
}

// 2. Le foyer : une maison, deux adultes, un lien d'invitation.
function Foyer() {
  return (
    <Cadre>
      <Maison x={30} y={44} couleur={C.lagonFonce} />
      <Personne x={92} y={66} couleur={C.lagonFonce} />
      <Personne x={118} y={66} couleur={C.palme} />
      <g transform="translate(160 46)">
        <rect
          x="0"
          y="0"
          width="58"
          height="38"
          rx="8"
          fill={C.ecume}
          stroke={C.lagon}
          strokeWidth="2.5"
        />
        <path
          d="M14 19 h30"
          stroke={C.lagonFonce}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M36 12 l8 7 l-8 7"
          fill="none"
          stroke={C.lagonFonce}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <text x="189" y="102" textAnchor="middle" fontSize="11" fill={C.doux}>
        lien 7 jours
      </text>
    </Cadre>
  )
}

// 3. Enfants et activités : une petite silhouette, un siège, une semaine.
function EnfantsActivites() {
  return (
    <Cadre>
      <Personne x={34} y={62} echelle={0.85} couleur={C.palme} />
      <g transform="translate(64 78)">
        <rect x="0" y="10" width="26" height="12" rx="4" fill={C.lagon} />
        <rect x="18" y="0" width="8" height="22" rx="3" fill={C.lagon} />
      </g>
      <g transform="translate(118 30)">
        <rect
          x="0"
          y="0"
          width="96"
          height="80"
          rx="10"
          fill={C.ecume}
          stroke={C.lagonFonce}
          strokeWidth="2.5"
        />
        <rect x="0" y="0" width="96" height="18" rx="10" fill={C.lagonFonce} />
        {[0, 1, 2, 3, 4].map((i) => (
          <rect
            key={i}
            x={10 + i * 16}
            y={30}
            width="10"
            height="10"
            rx="2"
            fill={i === 2 ? C.palme : C.sable}
          />
        ))}
        {[0, 1, 2, 3, 4].map((i) => (
          <rect
            key={`b${i}`}
            x={10 + i * 16}
            y={50}
            width="10"
            height="10"
            rx="2"
            fill={i === 2 ? C.palme : C.sable}
          />
        ))}
      </g>
    </Cadre>
  )
}

// 4. Le hub : un club au centre, des foyers autour, un cadenas.
function Hub() {
  const autour = [
    [40, 34],
    [176, 30],
    [36, 96],
    [178, 96],
  ]
  return (
    <Cadre>
      {autour.map(([x, y]) => (
        <line
          key={`${x}${y}`}
          x1={120}
          y1={70}
          x2={x + 14}
          y2={y + 10}
          stroke={C.lagon}
          strokeWidth="2"
        />
      ))}
      <circle cx="120" cy="70" r="26" fill={C.lagonFonce} />
      <path
        d="M113 58 v24 M113 58 h16 l-4 6 l4 6 h-16"
        fill={C.ecume}
        stroke={C.ecume}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {autour.map(([x, y], i) => (
        <Personne
          key={`p${x}${y}`}
          x={x + 4}
          y={y - 4}
          echelle={0.75}
          couleur={i % 2 ? C.palme : C.lagon}
        />
      ))}
      <g transform="translate(136 86)">
        <rect x="0" y="8" width="20" height="16" rx="3" fill={C.encre} />
        <path
          d="M4 8 v-3 a6 6 0 0 1 12 0 v3"
          fill="none"
          stroke={C.encre}
          strokeWidth="3"
        />
      </g>
    </Cadre>
  )
}

// 5. Le calendrier : jour, semaine, mois, et un domicile qui reste flou.
function Calendrier() {
  return (
    <Cadre>
      <g transform="translate(24 28)">
        {['Jour', 'Semaine', 'Mois'].map((l, i) => (
          <g key={l} transform={`translate(${i * 56} 0)`}>
            <rect
              x="0"
              y="0"
              width="50"
              height="18"
              rx="9"
              fill={i === 1 ? C.lagonFonce : C.ecume}
              stroke={C.lagonFonce}
              strokeWidth="1.5"
            />
            <text
              x="25"
              y="13"
              textAnchor="middle"
              fontSize="10"
              fill={i === 1 ? C.ecume : C.lagonFonce}
            >
              {l}
            </text>
          </g>
        ))}
      </g>
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(24 ${56 + i * 22})`}>
          <rect x="0" y="0" width="156" height="16" rx="6" fill={C.ecume} />
          <rect
            x="0"
            y="0"
            width="5"
            height="16"
            rx="2"
            fill={i === 1 ? C.palme : C.lagon}
          />
          <rect
            x="12"
            y="5"
            width={60 + i * 14}
            height="6"
            rx="3"
            fill={C.doux}
            opacity="0.5"
          />
        </g>
      ))}
      <g transform="translate(192 62)">
        <circle cx="16" cy="18" r="18" fill={C.lagon} opacity="0.25" />
        <Maison x={-6} y={-4} couleur={C.doux} />
      </g>
    </Cadre>
  )
}

// 6. Demander et accorder : deux bulles, une proposition, deux accords.
function DemanderAccorder() {
  return (
    <Cadre>
      <g transform="translate(22 26)">
        <rect
          x="0"
          y="0"
          width="74"
          height="30"
          rx="12"
          fill={C.ecume}
          stroke={C.lagon}
          strokeWidth="2"
        />
        <path d="M14 30 l-4 10 l12 -10 Z" fill={C.lagon} />
        <rect
          x="12"
          y="11"
          width="48"
          height="8"
          rx="4"
          fill={C.lagon}
          opacity="0.6"
        />
      </g>
      <g transform="translate(144 22)">
        <rect
          x="0"
          y="0"
          width="74"
          height="30"
          rx="12"
          fill={C.ecume}
          stroke={C.palme}
          strokeWidth="2"
        />
        <path d="M60 30 l4 10 l-12 -10 Z" fill={C.palme} />
        <rect
          x="12"
          y="11"
          width="48"
          height="8"
          rx="4"
          fill={C.palme}
          opacity="0.6"
        />
      </g>
      <g transform="translate(82 64)">
        <rect
          x="0"
          y="0"
          width="76"
          height="62"
          rx="8"
          fill={C.ecume}
          stroke={C.lagonFonce}
          strokeWidth="2.5"
        />
        {[0, 1, 2].map((i) => (
          <rect
            key={i}
            x="10"
            y={12 + i * 13}
            width={50 - i * 8}
            height="6"
            rx="3"
            fill={C.doux}
            opacity="0.5"
          />
        ))}
      </g>
      <Coche x={58} y={92} />
      <Coche x={158} y={92} />
    </Cadre>
  )
}

// 7. Le jour du trajet : prise en charge, trajet, remise confirmée.
function JourDuTrajet() {
  return (
    <Cadre>
      <Chemin d="M40 104 L200 104" />
      <Personne x={22} y={58} couleur={C.lagonFonce} />
      <Personne x={44} y={72} echelle={0.7} couleur={C.palme} />
      <Voiture x={92} y={66} couleur={C.lagon} />
      <Personne x={192} y={58} couleur={C.palme} />
      <Coche x={188} y={22} />
      <text x="14" y="128" textAnchor="start" fontSize="10" fill={C.doux}>
        prise en charge
      </text>
      <text x="226" y="128" textAnchor="end" fontSize="10" fill={C.doux}>
        remise confirmée
      </text>
    </Cadre>
  )
}

export const ILLUSTRATIONS = {
  bienvenue: Bienvenue,
  foyer: Foyer,
  enfants: EnfantsActivites,
  hub: Hub,
  calendrier: Calendrier,
  demander: DemanderAccorder,
  jour: JourDuTrajet,
} as const

export type IllustrationCle = keyof typeof ILLUSTRATIONS
