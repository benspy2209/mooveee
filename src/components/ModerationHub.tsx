import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'

// Planches 06 et 69, réservé aux responsables du hub (0036).
// Suspendre empêche les NOUVELLES demandes d'un membre ; ses trajets
// déjà réservés restent affichés et se traitent à part. La suspension
// n'est visible que des responsables : jamais de sanction publique
// (interdit n° 5). Toute décision est journalisée. Un examen humain
// reste nécessaire : rien n'est automatique.

interface Membre {
  user_id: string
  first_name: string
  last_name: string | null
  is_admin: boolean
}

interface Ligne {
  id: string
  user_id: string | null
  action: string
  created_at: string
}

const LIBELLE_ACTION: Record<string, string> = {
  demande: 'a demandé à rejoindre',
  validation: 'a été validé',
  retrait: 'a été retiré',
  nomme_responsable: 'a été nommé responsable',
  responsable_retire: 'n’est plus responsable',
  suspension: 'a été suspendu des nouvelles demandes',
  levee_suspension: 'n’est plus suspendu',
}

export function ModerationHub({
  hubId,
  membres,
}: {
  hubId: string
  membres: Array<Membre>
}) {
  const { user } = useAuth()
  const [suspendus, setSuspendus] = useState<Set<string>>(new Set())
  const [journal, setJournal] = useState<Array<Ligne>>([])
  const [erreur, setErreur] = useState<string | null>(null)

  const charger = useCallback(async () => {
    const [s, j] = await Promise.all([
      supabase
        .from('hub_member_suspensions')
        .select('user_id')
        .eq('hub_id', hubId),
      supabase
        .from('hub_membership_log')
        .select('id, user_id, action, created_at')
        .eq('hub_id', hubId)
        .order('created_at', { ascending: false })
        .limit(20),
    ])
    setSuspendus(new Set((s.data ?? []).map((x) => x.user_id)))
    setJournal(j.data ?? [])
  }, [hubId])

  useEffect(() => {
    void charger()
  }, [charger])

  async function basculer(userId: string) {
    if (!user) return
    setErreur(null)
    const { error } = suspendus.has(userId)
      ? await supabase
          .from('hub_member_suspensions')
          .delete()
          .eq('hub_id', hubId)
          .eq('user_id', userId)
      : await supabase.from('hub_member_suspensions').insert({
          hub_id: hubId,
          user_id: userId,
          suspended_by: user.id,
        })
    if (error) setErreur(error.message)
    void charger()
  }

  const nom = (id: string | null) => {
    const m = membres.find((x) => x.user_id === id)
    return m
      ? `${m.first_name}${m.last_name ? ` ${m.last_name}` : ''}`
      : 'Un membre'
  }

  return (
    <details className="mt-6 rounded-2xl border border-gray-200 p-4 text-sm">
      <summary className="cursor-pointer font-medium text-gray-800">
        Modération (responsables seulement)
      </summary>
      <p className="mt-2 text-xs text-gray-500">
        Suspendre bloque les nouvelles demandes d’un membre, sans toucher à ses
        trajets en cours. Seuls les responsables le voient. Prévenez la personne
        et l’équipe Mooveee pour un examen humain.
      </p>
      <ul className="mt-2 space-y-1">
        {membres
          .filter((m) => !m.is_admin && m.user_id !== user?.id)
          .map((m) => (
            <li
              key={m.user_id}
              className="flex items-center justify-between gap-2"
            >
              <span>
                {nom(m.user_id)}
                {suspendus.has(m.user_id) && (
                  <span className="ml-1 text-xs text-red-700">(suspendu)</span>
                )}
              </span>
              <button
                type="button"
                onClick={() => void basculer(m.user_id)}
                className="text-xs text-gray-600 underline"
              >
                {suspendus.has(m.user_id) ? 'Lever la suspension' : 'Suspendre'}
              </button>
            </li>
          ))}
      </ul>
      {erreur && <p className="mt-2 text-xs text-red-700">{erreur}</p>}
      <p className="mt-4 font-medium text-gray-800">Journal du hub</p>
      {journal.length === 0 ? (
        <p className="mt-1 text-xs text-gray-500">Rien d’enregistré.</p>
      ) : (
        <ul className="mt-1 space-y-0.5 text-xs text-gray-600">
          {journal.map((l) => (
            <li key={l.id}>
              {new Date(l.created_at).toLocaleString('fr-BE', {
                timeZone: 'Europe/Brussels',
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              })}{' '}
              · {nom(l.user_id)} {LIBELLE_ACTION[l.action] ?? l.action}
            </li>
          ))}
        </ul>
      )}
    </details>
  )
}
