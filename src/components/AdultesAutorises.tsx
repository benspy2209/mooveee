import { useCallback, useEffect, useState } from 'react'
import { UserPlus } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { LigneCarte } from '@/components/ui-mooveee'
import { supabase } from '@/lib/supabase'

import type { FormEvent } from 'react'
import { messageErreur } from '@/lib/erreurs'

// Planche 05 : pour chaque enfant, qui peut demander un trajet, conduire
// ou recevoir l'enfant. Visible seulement par sa famille (0036).
// Être relié à une famille dans Mooveee ne donne jamais, à lui seul, le
// droit de récupérer un enfant : il faut figurer ici, ou être nommé dans
// le récapitulatif approuvé du trajet.

interface Adulte {
  id: string
  name: string
  relation: string | null
  can_request: boolean
  can_drive: boolean
  can_receive: boolean
  revoked_at: string | null
}

export function AdultesAutorises({
  childId,
  prenom,
}: {
  childId: string
  prenom: string
}) {
  const { user } = useAuth()
  const [adultes, setAdultes] = useState<Array<Adulte>>([])
  const [ouvert, setOuvert] = useState(false)
  const [nom, setNom] = useState('')
  const [relation, setRelation] = useState('')
  const [recevoir, setRecevoir] = useState(true)
  const [conduire, setConduire] = useState(false)
  const [demander, setDemander] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const charger = useCallback(async () => {
    const { data } = await supabase
      .from('child_authorized_adults')
      .select(
        'id, name, relation, can_request, can_drive, can_receive, revoked_at',
      )
      .eq('child_id', childId)
      .order('created_at')
    setAdultes(data ?? [])
  }, [childId])

  useEffect(() => {
    void charger()
  }, [charger])

  async function ajouter(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setErreur(null)
    const { error } = await supabase.from('child_authorized_adults').insert({
      child_id: childId,
      name: nom.trim(),
      relation: relation.trim() || null,
      can_receive: recevoir,
      can_drive: conduire,
      can_request: demander,
      created_by: user.id,
    })
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setNom('')
    setRelation('')
    setOuvert(false)
    void charger()
  }

  async function revoquer(id: string) {
    setErreur(null)
    const { error } = await supabase
      .from('child_authorized_adults')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', id)
    if (error) setErreur(messageErreur(error))
    void charger()
  }

  const actifs = adultes.filter((a) => !a.revoked_at)
  const droits = (a: Adulte) =>
    [
      a.can_receive && 'recevoir',
      a.can_drive && 'conduire',
      a.can_request && 'demander un trajet',
    ]
      .filter(Boolean)
      .join(', ')

  return (
    <section
      aria-label={`Adultes autorisés pour ${prenom}`}
      className="space-y-3 border-t border-[var(--bordure)] pt-3 text-sm"
    >
      <h3 className="text-base font-bold text-[var(--forest)]">
        Adultes autorisés pour {prenom}
      </h3>
      {actifs.length === 0 ? (
        // Topo point 13 : l'aide ne s'affiche que tant qu'aucun adulte
        // n'est ajouté pour cet enfant, en petit.
        <p className="text-xs leading-relaxed text-gray-500">
          Personnes qui peuvent récupérer {prenom} à l’arrivée, sans utiliser
          Mooveee : une voisine, une baby-sitter, une grand-mère sans
          smartphone… Pour quelqu’un qui conduit aussi, invitez-le plutôt dans
          votre foyer.
        </p>
      ) : (
        <ul className="space-y-2">
          {actifs.map((a) => (
            <li key={a.id}>
              <LigneCarte
                titre={
                  <>
                    {a.name}
                    {a.relation ? ` (${a.relation})` : ''}
                  </>
                }
                sousTitre={droits(a) || 'aucun droit'}
                statut="ok"
                libelleStatut="autorisé"
                droite={
                  <span
                    aria-hidden
                    className="avatar-dot order-first"
                    style={{ width: 40, height: 40 }}
                  >
                    {a.name.charAt(0).toUpperCase()}
                  </span>
                }
              />
              <div className="mt-1 text-right">
                <button
                  type="button"
                  onClick={() => void revoquer(a.id)}
                  className="px-2 text-sm text-gray-600 underline"
                >
                  Révoquer
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {ouvert ? (
        <form
          onSubmit={(e) => void ajouter(e)}
          className="island-shell space-y-3 rounded-3xl p-4"
        >
          <input
            required
            minLength={2}
            maxLength={80}
            placeholder="Nom de l’adulte"
            aria-label="Nom de l’adulte"
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            className="w-full field-lagoon px-4 py-3 text-base"
          />
          <input
            maxLength={60}
            placeholder="Lien avec l’enfant (facultatif)"
            aria-label="Lien avec l’enfant"
            value={relation}
            onChange={(e) => setRelation(e.target.value)}
            className="w-full field-lagoon px-4 py-3 text-base"
          />
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={recevoir}
                onChange={(e) => setRecevoir(e.target.checked)}
              />
              Peut recevoir
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={conduire}
                onChange={(e) => setConduire(e.target.checked)}
              />
              Peut conduire
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={demander}
                onChange={(e) => setDemander(e.target.checked)}
              />
              Peut demander un trajet
            </label>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setOuvert(false)}
              className="btn-ghost px-4 py-2 text-sm"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="btn-lagoon px-4 py-2 text-sm font-semibold"
            >
              Ajouter
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setOuvert(true)}
          className="btn-ghost flex w-full items-center gap-3 px-4 py-3 text-left text-sm"
        >
          <UserPlus aria-hidden className="h-5 w-5" />
          Ajouter un adulte autorisé
        </button>
      )}
      {erreur && <p className="text-sm text-red-700">{erreur}</p>}
    </section>
  )
}
