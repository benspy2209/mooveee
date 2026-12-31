// Lot C (retour du 30/12) : sélecteur « Liste / Carte ». Le parent qui
// préfère le texte n'ouvre jamais une carte ; celui qui visualise mieux
// bascule et retrouve les mêmes informations et les mêmes boutons. La
// dernière vue choisie est mémorisée sur cet appareil, une clé par écran.
import { useState } from 'react'
import type { ReactNode } from 'react'

export type Vue = 'liste' | 'carte'

const PREFIXE = 'mooveee.vue.'

export function vueMemorisee(ecran: string, defaut: Vue = 'liste'): Vue {
  try {
    const v = window.localStorage.getItem(PREFIXE + ecran)
    return v === 'carte' || v === 'liste' ? v : defaut
  } catch {
    return defaut
  }
}

export function useVueMemorisee(ecran: string, defaut: Vue = 'liste') {
  const [vue, setVueEtat] = useState<Vue>(() =>
    typeof window === 'undefined' ? defaut : vueMemorisee(ecran, defaut),
  )
  const setVue = (v: Vue) => {
    setVueEtat(v)
    try {
      window.localStorage.setItem(PREFIXE + ecran, v)
    } catch {
      // stockage indisponible (navigation privée) : la vue vaut pour la session
    }
  }
  return [vue, setVue] as const
}

export function SelecteurVue({
  vue,
  onChange,
  className,
}: {
  vue: Vue
  onChange: (v: Vue) => void
  className?: string
}) {
  const bouton = (v: Vue, libelle: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={vue === v}
      onClick={() => onChange(v)}
      className={
        'flex-1 rounded-full px-4 py-1.5 text-sm font-semibold transition ' +
        (vue === v
          ? 'bg-[var(--forest)] text-white'
          : 'text-[var(--sea-ink)] hover:bg-white/60')
      }
    >
      {libelle}
    </button>
  )
  return (
    <div
      role="tablist"
      aria-label="Affichage"
      className={
        'inline-flex w-full max-w-xs rounded-full border border-[var(--line)] bg-[var(--surface)] p-1 ' +
        (className ?? '')
      }
    >
      {bouton('liste', 'Liste')}
      {bouton('carte', 'Carte')}
    </div>
  )
}

export function ListeCarte({
  ecran,
  liste,
  carte,
  defaut = 'liste',
  className,
}: {
  /** Clé de mémorisation (« aider », « cercle », « calendrier »…). */
  ecran: string
  liste: ReactNode
  carte: ReactNode
  defaut?: Vue
  className?: string
}) {
  const [vue, setVue] = useVueMemorisee(ecran, defaut)
  return (
    <div className={className}>
      <SelecteurVue vue={vue} onChange={setVue} className="mb-3" />
      {vue === 'liste' ? liste : carte}
    </div>
  )
}
