import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { BellRing, CircleCheck, MessageCircle, UserPlus, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { messageErreur } from '@/lib/erreurs'
import { BRUSSELS_TZ } from '@/lib/trips'
import {
  invitationLink,
  shareRequestMessage,
  whatsappShareUrl,
} from '@/lib/invitation'

// Retour du 30/12, G2 : quand personne ne répond, le parent n'est jamais
// face à un silence. Quatre actions : relancer le cercle (au plus une
// fois toutes les 12 heures, relancer_need 0077), partager dans un groupe
// WhatsApp (message prêt, sans prénom d'enfant ni adresse), inviter une
// famille, ou s'en occuper soi-même (cancel_need, 0070).
// Pas de rayon à élargir : les demandes partent déjà vers tout le cercle.

export function PersonnePourLinstant({
  tripId,
  direction,
  scheduledAt,
  lieu,
  onChange,
}: {
  tripId: string
  direction: 'aller' | 'retour'
  scheduledAt: string
  lieu: string | null
  onChange: () => void | Promise<void>
}) {
  const [cercle, setCercle] = useState<{
    name: string
    join_code: string
  } | null>(null)
  const [occupe, setOccupe] = useState<'relance' | 'stop' | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [origin, setOrigin] = useState('')

  useEffect(() => {
    setOrigin(window.location.origin)
    void supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return
      const { data: m } = await supabase
        .from('hub_members')
        .select('hubs(name, join_code)')
        .eq('user_id', data.user.id)
        .not('validated_at', 'is', null)
        .limit(1)
        .maybeSingle()
      if (m?.hubs) setCercle(m.hubs)
    })
  }, [])

  async function relancer() {
    setOccupe('relance')
    setErreur(null)
    setInfo(null)
    const { data, error } = await supabase.rpc('relancer_need', {
      p_trip: tripId,
    })
    setOccupe(null)
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setInfo(
      data > 0
        ? `Rappel envoyé à ${data} parent${data > 1 ? 's' : ''} du cercle.`
        : 'Tous les parents du cercle ont déjà vu la demande.',
    )
    await onChange()
  }

  async function arreter() {
    setOccupe('stop')
    setErreur(null)
    const { error } = await supabase.rpc('cancel_need', { p_trip: tripId })
    setOccupe(null)
    if (error) setErreur(messageErreur(error))
    await onChange()
  }

  const d = new Date(scheduledAt)
  const jour = d.toLocaleDateString('fr-BE', {
    timeZone: BRUSSELS_TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const heure = d.toLocaleTimeString('fr-BE', {
    timeZone: BRUSSELS_TZ,
    hour: '2-digit',
    minute: '2-digit',
  })
  const message =
    cercle && origin
      ? shareRequestMessage({
          hubName: cercle.name,
          direction,
          lieu,
          jour: `le ${jour}`,
          heure,
          link: invitationLink(cercle.join_code, origin),
        })
      : null

  return (
    <section className="rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--peche)]/40 p-4 text-sm text-[var(--forest)]">
      <h3 className="font-bold">Personne pour l’instant</h3>
      <p className="mt-1 text-gray-700">
        Personne n’a encore répondu. Vous pouvez :
      </p>
      <div className="mt-3 grid gap-2">
        <button
          type="button"
          disabled={occupe !== null}
          onClick={() => void relancer()}
          className="flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 text-left font-semibold disabled:opacity-60"
        >
          <BellRing aria-hidden className="h-4 w-4 shrink-0" />
          {occupe === 'relance' ? 'Envoi…' : 'Relancer les parents du cercle'}
        </button>
        {message && (
          <a
            href={whatsappShareUrl(message)}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 font-semibold text-[var(--forest)] no-underline"
          >
            <MessageCircle aria-hidden className="h-4 w-4 shrink-0" />
            Partager dans un groupe WhatsApp
          </a>
        )}
        <Link
          to="/inviter"
          className="flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 font-semibold text-[var(--forest)] no-underline"
        >
          <UserPlus aria-hidden className="h-4 w-4 shrink-0" />
          Inviter une famille que je connais
        </Link>
        <button
          type="button"
          disabled={occupe !== null}
          onClick={() => void arreter()}
          className="flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 text-left font-semibold disabled:opacity-60"
        >
          <X aria-hidden className="h-4 w-4 shrink-0" />
          {occupe === 'stop' ? 'Un instant…' : 'Je m’en occupe finalement'}
        </button>
      </div>
      {message && (
        <p className="mt-2 text-xs text-gray-600">
          Le message dit seulement le trajet, le jour et l’heure : jamais le
          prénom de votre enfant ni votre adresse.
        </p>
      )}
      {info && (
        <p className="mt-2 flex items-start gap-1.5 text-[#1d6b3c]">
          <CircleCheck aria-hidden className="mt-0.5 h-4 w-4" />
          {info}
        </p>
      )}
      {erreur && (
        <p role="alert" className="mt-2 text-red-700">
          {erreur}
        </p>
      )}
    </section>
  )
}
