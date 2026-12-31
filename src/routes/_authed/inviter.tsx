import { useEffect, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { CircleCheck, Copy, MessageCircle, Share2 } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { messageErreur } from '@/lib/erreurs'
import { invitationLink, whatsappShareUrl } from '@/lib/invitation'
import { messageInvitation } from '@/lib/aide-chemin'
import { ecrirePrompts } from '@/components/FrequenceSuggestions'
import { TitreEcran } from '@/components/ui-mooveee'
import type { TypeCercle } from '@/lib/aide-chemin'

// Retour du 30/12, G4 : « Inviter des parents ». On choisit le cercle, le
// message est déjà écrit (adapté au type de cercle) et reste modifiable,
// avec le lien d'adhésion direct (/rejoindre?code=…). Mooveee ne lit
// jamais les contacts : c'est le parent qui choisit à qui envoyer, par la
// feuille de partage du téléphone. Chaque nouvelle famille reste validée
// par le responsable du cercle.

export const Route = createFileRoute('/_authed/inviter')({
  validateSearch: (search: Record<string, unknown>): { cercle?: string } =>
    typeof search.cercle === 'string' ? { cercle: search.cercle } : {},
  component: InviterPage,
})

interface Cercle {
  id: string
  name: string
  kind: TypeCercle
  join_code: string
}

const CONSEIL: Record<TypeCercle, string> = {
  ecole:
    'Invitez toute l’école plutôt que la seule classe : les frères et sœurs en profitent aussi.',
  club: 'Le groupe des parents du club (ou de l’équipe) est un bon endroit.',
  conservatoire: 'Le groupe des parents des cours est un bon endroit.',
  quartier: 'Le groupe des voisins est un bon endroit.',
  autre: 'Envoyez-le aux parents qui font les mêmes trajets que vous.',
}

function InviterPage() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const { cercle: cercleDemande } = Route.useSearch()
  const [cercles, setCercles] = useState<Array<Cercle> | null>(null)
  const [choisi, setChoisi] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [modifie, setModifie] = useState(false)
  const [origin, setOrigin] = useState('')
  const [info, setInfo] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [partageNatif, setPartageNatif] = useState(false)

  useEffect(() => {
    setOrigin(window.location.origin)
    setPartageNatif(typeof navigator.share === 'function')
  }, [])

  useEffect(() => {
    if (!userId) return
    void supabase
      .from('hub_members')
      .select('hubs(id, name, kind, join_code)')
      .eq('user_id', userId)
      .not('validated_at', 'is', null)
      .then(({ data, error }) => {
        if (error) {
          setErreur(messageErreur(error))
          setCercles([])
          return
        }
        const liste = data.map((m) => m.hubs)
        setCercles(liste)
        const initial =
          liste.find((c) => c.id === cercleDemande)?.id ??
          (liste.length > 0 ? liste[0].id : null)
        setChoisi(initial)
      })
  }, [userId, cercleDemande])

  const cercle = cercles?.find((c) => c.id === choisi) ?? null
  const lien = cercle && origin ? invitationLink(cercle.join_code, origin) : ''

  useEffect(() => {
    if (!cercle || !lien || modifie) return
    setMessage(messageInvitation(cercle.kind, cercle.name, lien))
  }, [cercle, lien, modifie])

  async function noterInvitation() {
    if (userId)
      await ecrirePrompts(userId, { invite_last_at: new Date().toISOString() })
  }

  async function copier(texte: string, quoi: string) {
    setErreur(null)
    try {
      await navigator.clipboard.writeText(texte)
      setInfo(`${quoi} copié.`)
      void noterInvitation()
    } catch {
      setErreur('Impossible de copier : sélectionnez le texte à la main.')
    }
  }

  async function partager() {
    setErreur(null)
    try {
      await navigator.share({ text: message })
      setInfo('Merci ! Le responsable du cercle validera chaque famille.')
      void noterInvitation()
    } catch {
      // Partage annulé par le parent : rien à dire.
    }
  }

  if (cercles === null) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-gray-500">Chargement…</p>
      </div>
    )
  }

  return (
    <main className="min-h-screen px-4 py-8">
      <div className="mx-auto w-full max-w-lg space-y-5">
        <TitreEcran
          titre="Inviter des parents"
          sousTitre="Plus il y a de familles dans le cercle, plus c’est facile de trouver quelqu’un."
        />

        {cercles.length === 0 ? (
          <p className="text-sm text-gray-600">
            Rejoignez d’abord un cercle pour y inviter des parents.{' '}
            <Link to="/hubs" className="font-semibold underline">
              Mes cercles
            </Link>
          </p>
        ) : (
          <>
            {cercles.length > 1 && (
              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-bold text-[var(--forest)]">
                  Dans quel cercle ?
                </legend>
                {cercles.map((c) => (
                  <label
                    key={c.id}
                    className={`flex items-center gap-3 rounded-2xl border-[1.5px] p-3 text-sm ${
                      c.id === choisi
                        ? 'border-[var(--forest)] bg-white'
                        : 'border-[var(--bordure)] bg-[var(--carte)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="cercle"
                      checked={c.id === choisi}
                      onChange={() => {
                        setChoisi(c.id)
                        setModifie(false)
                      }}
                      className="h-4 w-4 accent-[var(--forest)]"
                    />
                    <span className="font-semibold text-[var(--forest)]">
                      {c.name}
                    </span>
                  </label>
                ))}
              </fieldset>
            )}

            {cercle && (
              <p className="rounded-xl bg-[var(--menthe)] p-3 text-sm text-[var(--forest)]">
                {CONSEIL[cercle.kind]}
              </p>
            )}

            <div>
              <label
                htmlFor="message-invitation"
                className="mb-1 block text-sm font-bold text-[var(--forest)]"
              >
                Le message (vous pouvez le modifier)
              </label>
              <textarea
                id="message-invitation"
                value={message}
                rows={7}
                onChange={(e) => {
                  setMessage(e.target.value)
                  setModifie(true)
                }}
                className="w-full rounded-2xl border-[1.5px] border-[var(--bordure)] bg-white p-3 text-sm"
              />
            </div>

            <div className="grid gap-2">
              <a
                href={whatsappShareUrl(message)}
                target="_blank"
                rel="noreferrer"
                onClick={() => void noterInvitation()}
                className="flex items-center justify-center gap-2 btn-lagoon px-4 py-3 text-base font-semibold no-underline"
              >
                <MessageCircle aria-hidden className="h-5 w-5" />
                Partager via WhatsApp
              </a>
              {partageNatif && (
                <button
                  type="button"
                  onClick={() => void partager()}
                  className="flex items-center justify-center gap-2 btn-ghost px-4 py-2.5 text-sm font-semibold"
                >
                  <Share2 aria-hidden className="h-4 w-4" />
                  Autre application
                </button>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!lien}
                  onClick={() => void copier(lien, 'Lien')}
                  className="flex items-center justify-center gap-2 btn-ghost px-3 py-2.5 text-sm font-semibold"
                >
                  <Copy aria-hidden className="h-4 w-4" />
                  Copier le lien
                </button>
                <button
                  type="button"
                  onClick={() => void copier(message, 'Message')}
                  className="flex items-center justify-center gap-2 btn-ghost px-3 py-2.5 text-sm font-semibold"
                >
                  <Copy aria-hidden className="h-4 w-4" />
                  Copier le message
                </button>
              </div>
            </div>

            {info && (
              <p className="flex items-start gap-1.5 text-sm text-[#1d6b3c]">
                <CircleCheck aria-hidden className="mt-0.5 h-4 w-4" />
                {info}
              </p>
            )}

            <p className="text-xs text-gray-600">
              Mooveee ne lit jamais vos contacts : c’est vous qui choisissez à
              qui envoyer. Chaque nouvelle famille est validée par le
              responsable du cercle avant de voir les trajets.
            </p>
          </>
        )}

        {erreur && (
          <p role="alert" className="text-sm text-red-700">
            {erreur}
          </p>
        )}
      </div>
    </main>
  )
}
