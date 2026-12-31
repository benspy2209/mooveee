import type { CouleurMacaron } from '@/lib/macaron'

// Lot D (retour du 30/12) : l'anneau du macaron. Le chiffre mesure le
// trajet, jamais la personne ; le détail reste toujours visible à côté.
const TEINTE: Record<CouleurMacaron, string> = {
  vert: '#1d8a4c',
  orange: '#e08a1e',
  gris: '#9aa0a6',
}

export function AnneauMacaron({
  pct,
  couleur,
  taille = 56,
}: {
  pct: number
  couleur: CouleurMacaron
  taille?: number
}) {
  const r = 22
  const c = 2 * Math.PI * r
  const plein = (Math.max(0, Math.min(100, pct)) / 100) * c
  return (
    <svg
      viewBox="0 0 56 56"
      width={taille}
      height={taille}
      role="img"
      aria-label={`${pct} %`}
      className="shrink-0"
    >
      <circle
        cx="28"
        cy="28"
        r={r}
        fill="white"
        stroke="#ece6da"
        strokeWidth="6"
      />
      <circle
        cx="28"
        cy="28"
        r={r}
        fill="none"
        stroke={TEINTE[couleur]}
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={`${plein} ${c}`}
        transform="rotate(-90 28 28)"
      />
      <text
        x="28"
        y="32.5"
        textAnchor="middle"
        fontSize="13"
        fontWeight="700"
        fill={couleur === 'gris' ? '#5f6368' : '#1f3d2b'}
      >
        {pct} %
      </text>
    </svg>
  )
}
