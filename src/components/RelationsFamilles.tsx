import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

// Planches 59 à 61, dans « Mon foyer » : liens facultatifs avec d'autres
// familles, et blocages. Un lien ne réserve rien et n'ouvre aucun
// calendrier. Retirer un lien ou débloquer ne prévient personne.

interface Relation {
  kind: string
  id: string
  other_household_name: string
  status: string
  proposed_by_me: boolean
}

export function RelationsFamilles() {
  const [relations, setRelations] = useState<Array<Relation>>([])
  const [erreur, setErreur] = useState<string | null>(null)

  const charger = useCallback(async () => {
    const { data } = await supabase.rpc('my_family_relations')
    setRelations(data ?? [])
  }, [])

  useEffect(() => {
    void charger()
  }, [charger])

  async function accepter(id: string) {
    setErreur(null)
    const { error } = await supabase.rpc('accept_family_link', { p_link: id })
    if (error) setErreur(error.message)
    void charger()
  }

  async function retirer(r: Relation) {
    setErreur(null)
    const { error } = await supabase
      .from(r.kind === 'lien' ? 'family_links' : 'family_blocks')
      .delete()
      .eq('id', r.id)
    if (error) setErreur(error.message)
    void charger()
  }

  if (relations.length === 0) return null

  return (
    <div className="island-shell rounded-3xl p-6 text-sm">
      <h2 className="text-base font-semibold">Familles liées</h2>
      <ul className="mt-2 space-y-2">
        {relations.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-2">
            <span>
              {r.other_household_name}
              <span className="ml-1 text-xs text-gray-500">
                {r.kind === 'blocage'
                  ? '· bloquée'
                  : r.status === 'accepte'
                    ? '· lien actif'
                    : r.proposed_by_me
                      ? '· lien proposé, en attente'
                      : '· vous propose un lien'}
              </span>
            </span>
            <span className="flex gap-2">
              {r.kind === 'lien' &&
                r.status === 'propose' &&
                !r.proposed_by_me && (
                  <button
                    type="button"
                    onClick={() => void accepter(r.id)}
                    className="text-xs font-medium text-teal-800 underline"
                  >
                    Accepter
                  </button>
                )}
              <button
                type="button"
                onClick={() => void retirer(r)}
                className="text-xs text-gray-500 underline"
              >
                {r.kind === 'blocage' ? 'Débloquer' : 'Retirer'}
              </button>
            </span>
          </li>
        ))}
      </ul>
      {erreur && <p className="mt-2 text-xs text-red-700">{erreur}</p>}
    </div>
  )
}
