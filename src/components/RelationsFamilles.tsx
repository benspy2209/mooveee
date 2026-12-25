import { useCallback, useEffect, useState } from 'react'
import { Ban, HeartHandshake } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { LigneCarte } from '@/components/ui-mooveee'
import { messageErreur } from '@/lib/erreurs'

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
    if (error) setErreur(messageErreur(error))
    void charger()
  }

  async function retirer(r: Relation) {
    setErreur(null)
    const { error } = await supabase
      .from(r.kind === 'lien' ? 'family_links' : 'family_blocks')
      .delete()
      .eq('id', r.id)
    if (error) setErreur(messageErreur(error))
    void charger()
  }

  if (relations.length === 0) return null

  const libelle = (r: Relation) =>
    r.kind === 'blocage'
      ? 'Bloquée'
      : r.status === 'accepte'
        ? 'Lien actif'
        : r.proposed_by_me
          ? 'Lien proposé, en attente'
          : 'Vous propose un lien'

  return (
    <section aria-labelledby="familles-liees" className="space-y-3">
      <h2
        id="familles-liees"
        className="text-lg font-bold text-[var(--forest)]"
      >
        Familles liées et bloquées
      </h2>
      <ul className="space-y-3">
        {relations.map((r) => {
          const actif = r.kind === 'lien' && r.status === 'accepte'
          const propose = r.kind === 'lien' && r.status === 'propose'
          return (
            <li key={r.id}>
              <LigneCarte
                actif={actif}
                icone={r.kind === 'blocage' ? Ban : HeartHandshake}
                teinte={r.kind === 'blocage' ? 'peche' : 'menthe'}
                titre={r.other_household_name}
                sousTitre={libelle(r)}
                statut={
                  r.kind === 'blocage' ? 'alerte' : actif ? 'ok' : 'attente'
                }
                libelleStatut={libelle(r)}
              />
              <div className="mt-1 flex justify-end gap-4 px-2 text-sm">
                {propose && !r.proposed_by_me && (
                  <button
                    type="button"
                    onClick={() => void accepter(r.id)}
                    className="font-semibold text-[var(--turquoise-deep)] underline"
                  >
                    Accepter
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void retirer(r)}
                  className={
                    r.kind === 'blocage'
                      ? 'btn-ghost px-3.5 py-1.5 text-sm font-semibold'
                      : 'text-gray-600 underline'
                  }
                >
                  {r.kind === 'blocage' ? 'Débloquer cette famille' : 'Retirer'}
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      {erreur && <p className="text-sm text-red-700">{erreur}</p>}
    </section>
  )
}
