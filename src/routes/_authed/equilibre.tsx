import { useCallback, useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { imbalanceIsDurable } from '@/lib/concierge'
import { Car, Heart, LifeBuoy, Scale, Sparkles } from 'lucide-react'
import { LigneCarte, TitreEcran } from '@/components/ui-mooveee'
import type { LucideIcon } from 'lucide-react'

import type { Database } from '@/types/database'
import { messageErreur } from '@/lib/erreurs'
import { IllustrationPicto, PictoMooves } from '@/components/Pictos'

type Movement = Database['public']['Enums']['moove_movement']

// Vocabulaire imposé (CLAUDE.md) : aide apportée, aide reçue, dynamique
// de participation. Jamais solde, crédit, gagner, dépenser. Aucun euro.
const MOVEMENT_LABELS: Record<Movement, string> = {
  gain: 'Aide apportée — trajet conduit',
  usage: 'Aide reçue — place sur un trajet',
  ajustement: 'Ajustement',
  fonds_solidarite: 'Fonds de solidarité',
  solde_initial: 'Dynamique initiale',
}

interface LedgerEntry {
  id: string
  movement: Movement
  amount: number
  reason: string | null
  created_at: string
}

const ICONE_MOUVEMENT: Record<Movement, LucideIcon> = {
  gain: Car,
  usage: Heart,
  ajustement: Scale,
  fonds_solidarite: LifeBuoy,
  solde_initial: Sparkles,
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-BE', {
    timeZone: 'Europe/Brussels',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

function formatAmount(amount: number): string {
  return `${amount > 0 ? '+' : amount < 0 ? '−' : ''}${Math.abs(amount)}`
}

export const Route = createFileRoute('/_authed/equilibre')({
  component: EquilibrePage,
})

function EquilibrePage() {
  const { user } = useAuth()
  const userId = user?.id ?? null

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [balance, setBalance] = useState(0)
  const [entries, setEntries] = useState<Array<LedgerEntry>>([])
  const [imbalanceWeeks, setImbalanceWeeks] = useState<number | null>(null)

  const load = useCallback(async () => {
    if (!userId) return
    setLoadError(null)

    const [balanceResult, ledgerResult, imbalanceResult] = await Promise.all([
      supabase
        .from('mooves_balance')
        .select('balance')
        .eq('user_id', userId)
        .maybeSingle(),
      supabase
        .from('mooves_ledger')
        .select('id, movement, amount, reason, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(200),
      // mooves_imbalance_weeks : tranché à 4 par le porteur (0016).
      // Alimente la détection Concierge de déséquilibre durable
      // ci-dessous ; null = détection désactivée.
      supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'mooves_imbalance_weeks')
        .maybeSingle(),
    ])

    const firstError =
      balanceResult.error ?? ledgerResult.error ?? imbalanceResult.error
    if (firstError || !ledgerResult.data) {
      setLoadError(messageErreur(firstError))
      setLoading(false)
      return
    }

    setBalance(balanceResult.data?.balance ?? 0)
    setEntries(ledgerResult.data)
    const weeks = imbalanceResult.data
      ? Number(imbalanceResult.data.value)
      : null
    setImbalanceWeeks(Number.isFinite(weeks) ? weeks : null)
    setLoading(false)
  }, [userId])

  useEffect(() => {
    void load()
  }, [load])

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-gray-500">Chargement…</p>
      </div>
    )
  }

  if (loadError) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-sm island-shell rounded-3xl p-8">
          <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              void load()
            }}
            className="mt-4 w-full btn-ghost px-4 py-2 text-sm"
          >
            Réessayer
          </button>
        </div>
      </main>
    )
  }

  // Concierge (étape 9) : déséquilibre durable — indicateur négatif
  // sans interruption depuis mooves_imbalance_weeks semaines. Message
  // STRICTEMENT PRIVÉ (cet écran ne montre que les données self, RLS),
  // formulé comme une proposition d'aide, jamais un reproche.
  const durableImbalance = imbalanceIsDurable(
    balance,
    entries,
    imbalanceWeeks ?? undefined,
    new Date(),
  )

  const helpGiven = entries
    .filter((e) => e.movement === 'gain')
    .reduce((sum, e) => sum + e.amount, 0)
  const helpReceived = Math.abs(
    entries
      .filter((e) => e.movement === 'usage')
      .reduce((sum, e) => sum + e.amount, 0),
  )

  return (
    <main className="min-h-screen px-4 py-6">
      <div className="mx-auto w-full max-w-lg space-y-4">
        <TitreEcran
          titre="Mon équilibre d’entraide"
          sousTitre="Ces informations sont strictement privées. Personne d’autre ne les voit : ni les familles du cercle, ni à côté d’un trajet, ni sur un profil."
        />

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4">
            <p className="text-3xl font-bold text-[var(--turquoise)]">
              {helpGiven}
            </p>
            <p className="mt-1 text-sm text-[var(--forest)]">Aide apportée</p>
          </div>
          <div className="rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4">
            <p className="text-3xl font-bold text-[var(--turquoise)]">
              {helpReceived}
            </p>
            <p className="mt-1 text-sm text-[var(--forest)]">Aide reçue</p>
          </div>
        </div>

        <LigneCarte
          icone={Scale}
          teinte="menthe"
          actif
          titre={`Dynamique de participation : ${formatAmount(balance)}`}
          sousTitre={
            /* Le message compare l'aide RÉELLEMENT échangée, pas la
               dynamique de participation : celle-ci part d'une dotation
               initiale, et s'y fier affichait « vous apportez plus d'aide
               que vous n'en recevez » à une famille dont les deux
               compteurs étaient encore à zéro (retour du porteur,
               20/10/2026). */
            <>
              {helpGiven === 0 &&
                helpReceived === 0 &&
                'Votre entraide n’a pas encore commencé : vous n’avez ni proposé ni reçu de place. La dynamique de participation ci-dessus est celle offerte au départ à chaque famille, elle ne vous engage à rien.'}
              {helpGiven > helpReceived &&
                'Vous apportez en ce moment plus d’aide que vous n’en recevez. Merci pour la communauté.'}
              {helpGiven === helpReceived &&
                (helpGiven > 0 || helpReceived > 0) &&
                'Votre participation est à l’équilibre entre aide apportée et aide reçue.'}
              {helpGiven < helpReceived &&
                'Vous recevez en ce moment plus d’aide que vous n’en apportez. C’est exactement à ça que sert l’entraide : rien n’est bloqué, demandez des places comme d’habitude.'}
            </>
          }
        />

        {durableImbalance && (
          <div className="rounded-2xl border-[1.5px] border-[var(--turquoise)] bg-[var(--menthe)] p-4 text-sm text-[var(--forest)]">
            <p className="font-bold">Un coup de main pour la suite ?</p>
            <p className="mt-1">
              Votre foyer reçoit plus d’aide qu’il n’en apporte depuis quelques
              semaines — et c’est très bien, l’entraide est là pour ça. Si vous
              souhaitez proposer des places à votre tour et que l’organisation
              coince (horaires, voiture, trajets qui ne collent pas), le
              Concierge Mooveee peut chercher avec vous des créneaux qui vous
              arrangent. Personne d’autre ne voit ce message.
            </p>
          </div>
        )}

        <h2 className="pt-2 text-lg font-bold text-[var(--forest)]">
          Historique de participation
        </h2>
        {entries.length === 0 ? (
          <>
            <p className="text-sm text-gray-500">
              Aucun mouvement pour le moment. Conduisez ou demandez une place
              via votre cercle : chaque trajet accepté apparaîtra ici.
            </p>
            <IllustrationPicto picto={PictoMooves} teinte="peche" />
          </>
        ) : (
          <ul className="space-y-3">
            {entries.map((entry) => (
              <li key={entry.id}>
                <LigneCarte
                  icone={ICONE_MOUVEMENT[entry.movement]}
                  teinte={entry.amount >= 0 ? 'menthe' : 'lavande'}
                  titre={MOVEMENT_LABELS[entry.movement]}
                  sousTitre={`${formatDate(entry.created_at)}${entry.reason ? ` · ${entry.reason}` : ''}`}
                  droite={
                    <span
                      className={`shrink-0 text-sm font-bold ${
                        entry.amount >= 0
                          ? 'text-[var(--valide)]'
                          : 'text-[var(--violet)]'
                      }`}
                    >
                      {formatAmount(entry.amount)} Mooves
                    </span>
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  )
}
