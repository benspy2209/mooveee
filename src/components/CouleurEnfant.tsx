// Topo de Stéphane, point 3 : la couleur d'un enfant, la même partout.
// Les teintes viennent toutes de lib/couleur-enfant.
import { COULEURS_ENFANT, TEINTE_ENFANT } from '@/lib/couleur-enfant'
import type { CouleurEnfant, TeinteEnfant } from '@/lib/couleur-enfant'

/** Pastille ronde à l'initiale de l'enfant, dans sa couleur. */
export function PastilleEnfant({
  initiale,
  teinte,
  taille = 'md',
  className = '',
}: {
  initiale: string
  teinte: TeinteEnfant
  taille?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const dim =
    taille === 'lg'
      ? 'h-16 w-16 text-xl'
      : taille === 'sm'
        ? 'h-9 w-9 text-sm'
        : 'h-12 w-12 text-[17px]'
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ${dim} ${className}`}
      style={{ background: teinte.fort }}
    >
      {initiale}
    </span>
  )
}

/** Étiquette au prénom de l'enfant (en-tête du calendrier). */
export function EtiquetteEnfant({
  prenom,
  teinte,
}: {
  prenom: string
  teinte: TeinteEnfant
}) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold"
      style={{
        background: teinte.fond,
        color: teinte.texte,
        borderColor: teinte.fort,
      }}
    >
      <span
        aria-hidden
        className="h-2 w-2 rounded-full"
        style={{ background: teinte.fort }}
      />
      {prenom}
    </span>
  )
}

/** Choix de la couleur sur la fiche de l'enfant (Mon foyer). */
export function ChoixCouleurEnfant({
  valeur,
  onChange,
  nom,
}: {
  valeur: CouleurEnfant
  onChange: (c: CouleurEnfant) => void
  nom: string
}) {
  return (
    <fieldset className="text-sm text-gray-700">
      <legend className="font-medium">Couleur de l’enfant</legend>
      <div className="mt-2 flex flex-wrap gap-3">
        {COULEURS_ENFANT.map((c) => {
          const t = TEINTE_ENFANT[c]
          const choisie = c === valeur
          return (
            <label
              key={c}
              className="flex cursor-pointer flex-col items-center gap-1 text-xs"
            >
              <input
                type="radio"
                name={nom}
                value={c}
                checked={choisie}
                onChange={() => onChange(c)}
                className="peer sr-only"
              />
              <span
                aria-hidden
                className="h-9 w-9 rounded-full peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-[var(--forest)]"
                style={{
                  background: t.fort,
                  boxShadow: choisie
                    ? `0 0 0 3px #fff, 0 0 0 5px ${t.fort}`
                    : undefined,
                }}
              />
              <span className={choisie ? 'font-semibold' : ''}>
                {t.libelle}
              </span>
            </label>
          )
        })}
      </div>
      <span className="mt-1 block text-xs text-gray-500">
        Reprise partout : calendrier, liste des trajets, activités.
      </span>
    </fieldset>
  )
}
