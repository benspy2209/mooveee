// Retour du 30/12, A5 : « Écrire à X » sous chaque réponse, avant l'accord,
// puis sur la fiche après l'accord. Un seul fil par réponse (need_messages,
// 0076), lu et écrit seulement par les deux foyers concernés. Pas de
// téléphone ici : il n'apparaît sur la fiche qu'après l'acceptation.
import { useCallback, useEffect, useState } from 'react'
import { MessageCircle } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { messageErreur } from '@/lib/erreurs'

interface Message {
  id: string
  author_first_name: string | null
  mine: boolean
  body: string
  created_at: string
}

function heure(iso: string) {
  return new Date(iso).toLocaleString('fr-BE', {
    timeZone: 'Europe/Brussels',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function FicheEchange({
  offerId,
  avec,
  ouvertParDefaut = false,
}: {
  offerId: string
  avec: string | null
  ouvertParDefaut?: boolean
}) {
  const [ouvert, setOuvert] = useState(ouvertParDefaut)
  const [messages, setMessages] = useState<Array<Message>>([])
  const [texte, setTexte] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const lire = useCallback(async () => {
    const { data, error } = await supabase.rpc('need_messages_for', {
      p_offer: offerId,
    })
    if (error) setErreur(messageErreur(error))
    else setMessages(data)
  }, [offerId])

  useEffect(() => {
    if (ouvert) void lire()
  }, [ouvert, lire])

  async function envoyer() {
    if (!texte.trim()) return
    setEnvoi(true)
    setErreur(null)
    const { error } = await supabase.rpc('send_need_message', {
      p_offer: offerId,
      p_body: texte,
    })
    setEnvoi(false)
    if (error) setErreur(messageErreur(error))
    else setTexte('')
    void lire()
  }

  const nom = avec ?? 'l’autre parent'
  if (!ouvert) {
    return (
      <button
        type="button"
        onClick={() => setOuvert(true)}
        className="flex w-full items-center justify-center gap-2 btn-ghost px-4 py-2.5 text-sm font-semibold"
      >
        <MessageCircle aria-hidden className="h-4 w-4" />
        Écrire à {nom}
      </button>
    )
  }
  return (
    <div className="space-y-2 rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-3 text-sm">
      <div className="flex items-center justify-between">
        <p className="font-bold text-[var(--forest)]">Échange avec {nom}</p>
        <button
          type="button"
          onClick={() => setOuvert(false)}
          className="text-xs text-gray-600 underline"
        >
          Fermer
        </button>
      </div>
      {messages.length === 0 ? (
        <p className="text-gray-600">Aucun message pour l’instant.</p>
      ) : (
        <ul className="max-h-60 space-y-1.5 overflow-y-auto">
          {messages.map((m) => (
            <li
              key={m.id}
              className={`rounded-xl px-3 py-2 ${m.mine ? 'ml-6 bg-[var(--menthe)]' : 'mr-6 bg-white'}`}
            >
              <span className="block text-xs text-gray-500">
                {m.mine ? 'Vous' : (m.author_first_name ?? nom)} ·{' '}
                {heure(m.created_at)}
              </span>
              {m.body}
            </li>
          ))}
        </ul>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void envoyer()
        }}
        className="flex gap-2"
      >
        <input
          value={texte}
          maxLength={1000}
          onChange={(e) => setTexte(e.target.value)}
          placeholder={`Votre message à ${nom}`}
          aria-label={`Votre message à ${nom}`}
          className="min-w-0 flex-1 field-lagoon px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={envoi || !texte.trim()}
          className="btn-lagoon px-4 py-2 text-sm font-semibold"
        >
          Envoyer
        </button>
      </form>
      <p className="text-xs text-gray-500">
        Ni adresse ni information médicale : le rendez-vous est un lieu public.
      </p>
      {erreur && <p className="text-xs text-red-700">{erreur}</p>}
    </div>
  )
}
