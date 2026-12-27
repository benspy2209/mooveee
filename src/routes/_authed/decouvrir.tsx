import { useEffect, useRef, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/lib/auth'
import { marquerVisiteVue } from '@/lib/visite'
import { activerPush, lireEtatPush } from '@/lib/push'
import type { EtatPush } from '@/lib/push'
import { SCENES } from '@/components/ScenesVisite'
import type { SceneCle } from '@/components/ScenesVisite'

// Lot 9 (étape 2) : la visite en huit écrans du 26/12 (PDF « Mooveee
// Visite application »). Plein écran : ni barre du bas ni flèche retour
// (_authed.tsx), « Passer » en haut à droite, huit points de progression.
// Une image qui bouge, une phrase, un bouton. Chaque écran est une entrée
// d'historique (?e=) : le bouton retour du téléphone revient à l'écran
// précédent ; un glissement vers la droite aussi. Rien n'est enregistré
// côté serveur : la marque « déjà vue » vit dans le navigateur.

interface Ecran {
  scene: SceneCle
  titre: string
  texte: string
  bouton: string
}

const ECRANS: Array<Ecran> = [
  {
    scene: 'promesse',
    titre: 'Les trajets des enfants, sans casse-tête',
    texte:
      'D’abord en famille, puis avec des familles de confiance de votre club.',
    bouton: 'C’est parti',
  },
  {
    scene: 'foyer',
    titre: 'Votre foyer, votre équipe',
    texte:
      'Les adultes qui s’occupent des enfants partagent le même calendrier.',
    bouton: 'Suivant',
  },
  {
    scene: 'enfant',
    titre: 'Un prénom, ses activités, c’est tout',
    texte: 'Les trajets aller et retour se créent tout seuls.',
    bouton: 'Suivant',
  },
  {
    scene: 'calendrier',
    titre: 'Un coup d’œil suffit',
    texte:
      'Vert, quelqu’un conduit. Orange, on cherche. Rouge, il manque quelqu’un.',
    bouton: 'Suivant',
  },
  {
    scene: 'cercle',
    titre: 'Des familles de confiance de votre club',
    texte:
      'On n’y entre que sur invitation, et seules ces familles voient vos demandes.',
    bouton: 'Suivant',
  },
  {
    scene: 'jourJ',
    titre: 'Vous êtes prévenu à chaque étape',
    texte: 'Ce sont les adultes qui déclarent, sans position en direct.',
    bouton: 'Suivant',
  },
  {
    scene: 'alertes',
    titre: 'Ne ratez rien',
    texte:
      'Activez les alertes : vous serez prévenu même quand l’app est fermée.',
    bouton: 'Activer les alertes',
  },
  {
    scene: 'fin',
    titre: 'Commençons par votre foyer',
    texte: 'Ajoutez l’autre parent, puis vos enfants. Deux minutes suffisent.',
    bouton: 'Créer mon foyer',
  },
]

export const Route = createFileRoute('/_authed/decouvrir')({
  validateSearch: (s: Record<string, unknown>): { e?: number } => {
    const n = Number(s.e)
    return Number.isInteger(n) && n >= 1 && n <= ECRANS.length ? { e: n } : {}
  },
  component: DecouvrirPage,
})

function DecouvrirPage() {
  const { e } = Route.useSearch()
  const index = (e ?? 1) - 1
  const ecran = ECRANS[index]
  const Scene = SCENES[ecran.scene]
  const navigate = useNavigate()
  const { user } = useAuth()
  const [aUnFoyer, setAUnFoyer] = useState<boolean | null>(null)
  const [push, setPush] = useState<EtatPush | null>(null)
  const [activation, setActivation] = useState(false)
  const debutGlisse = useRef<number | null>(null)

  useEffect(() => {
    if (!user) return
    void supabase
      .from('household_members')
      .select('household_id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setAUnFoyer(Boolean(data)))
  }, [user])

  useEffect(() => {
    void lireEtatPush()
      .then(setPush)
      .catch(() => setPush('non_supporte'))
  }, [])

  function aller(n: number) {
    void navigate({ to: '/decouvrir', search: { e: n + 1 } })
  }

  function quitter() {
    marquerVisiteVue()
    void navigate({ to: aUnFoyer === false ? '/foyer' : '/accueil' })
  }

  async function principal() {
    if (ecran.scene === 'alertes' && push === 'inactif') {
      setActivation(true)
      try {
        setPush(await activerPush())
      } catch {
        // L'activation se refait depuis les notifications : on avance.
      }
      setActivation(false)
    }
    if (index === ECRANS.length - 1) quitter()
    else aller(index + 1)
  }

  const finFoyerExistant = index === ECRANS.length - 1 && aUnFoyer === true
  const libelle =
    ecran.scene === 'alertes'
      ? push === 'inactif'
        ? activation
          ? 'Activation…'
          : ecran.bouton
        : 'Suivant'
      : finFoyerExistant
        ? 'Retour à l’accueil'
        : ecran.bouton

  return (
    <main
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[var(--creme)] px-5 pb-8 pt-[max(1rem,env(safe-area-inset-top))]"
      onTouchStart={(ev) => {
        debutGlisse.current = ev.touches[0].clientX
      }}
      onTouchEnd={(ev) => {
        const depart = debutGlisse.current
        debutGlisse.current = null
        if (depart === null) return
        const dx = ev.changedTouches[0].clientX - depart
        if (dx > 70 && index > 0) window.history.back()
        else if (dx < -70 && index < ECRANS.length - 1) aller(index + 1)
      }}
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <div className="flex items-center justify-between">
          <div
            className="flex gap-1.5"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={ECRANS.length}
            aria-valuenow={index + 1}
            aria-label={`Écran ${index + 1} sur ${ECRANS.length}`}
          >
            {ECRANS.map((x, i) => (
              <span
                key={x.scene}
                className="h-2 rounded-full transition-all"
                style={{
                  width: i === index ? 20 : 8,
                  background:
                    i <= index ? 'var(--turquoise-deep)' : 'var(--bordure)',
                }}
              />
            ))}
          </div>
          {index < ECRANS.length - 1 && (
            <button
              type="button"
              onClick={quitter}
              className="px-2 py-1 text-sm font-semibold text-gray-600"
            >
              Passer
            </button>
          )}
        </div>

        <div
          key={ecran.scene}
          className="flex flex-1 flex-col justify-center gap-8 py-6"
        >
          <Scene />
          <div className="space-y-3 text-center">
            <h1 className="display-title text-3xl leading-tight">
              {ecran.titre}
            </h1>
            <p className="text-base text-gray-700">{ecran.texte}</p>
            {ecran.scene === 'alertes' && push === 'iphone_a_installer' && (
              <p className="rounded-2xl bg-[var(--carte)] p-3 text-sm text-gray-700">
                Sur iPhone : touchez Partager dans Safari, puis « Sur l’écran
                d’accueil ». Ouvrez Mooveee depuis sa nouvelle icône pour
                activer les alertes.
              </p>
            )}
            {ecran.scene === 'alertes' && push === 'actif' && (
              <p className="text-sm font-semibold text-[var(--valide)]">
                Alertes activées sur ce téléphone.
              </p>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            disabled={activation}
            onClick={() => void principal()}
            className="btn-lagoon w-full px-4 py-4 text-lg font-semibold"
          >
            {libelle}
          </button>
          {ecran.scene === 'alertes' && push === 'inactif' && (
            <button
              type="button"
              onClick={() => aller(index + 1)}
              className="w-full btn-ghost px-4 py-2.5 text-sm"
            >
              Plus tard
            </button>
          )}
        </div>
      </div>
    </main>
  )
}
