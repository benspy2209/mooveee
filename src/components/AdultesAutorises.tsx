import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'

import type { FormEvent } from 'react'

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
      setErreur(error.message)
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
    if (error) setErreur(error.message)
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
    <div className="mt-3 rounded-xl bg-gray-50 p-3 text-sm">
      <p className="font-medium text-gray-800">
        Adultes autorisés pour {prenom}
      </p>
      {actifs.length === 0 ? (
        <p className="mt-1 text-xs text-gray-500">
          Aucun en dehors du foyer. Ajoutez par exemple une grand-mère qui peut
          recevoir {prenom} au retour.
        </p>
      ) : (
        <ul className="mt-1 space-y-1">
          {actifs.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-2">
              <span>
                {a.name}
                {a.relation ? ` (${a.relation})` : ''} ·{' '}
                {droits(a) || 'aucun droit'}
              </span>
              <button
                type="button"
                onClick={() => void revoquer(a.id)}
                className="text-xs text-gray-500 underline"
              >
                Révoquer
              </button>
            </li>
          ))}
        </ul>
      )}
      {ouvert ? (
        <form onSubmit={(e) => void ajouter(e)} className="mt-2 space-y-2">
          <input
            required
            minLength={2}
            maxLength={80}
            placeholder="Nom de l’adulte"
            aria-label="Nom de l’adulte"
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            className="w-full field-lagoon px-3 py-2 text-sm"
          />
          <input
            maxLength={60}
            placeholder="Lien avec l’enfant (facultatif)"
            aria-label="Lien avec l’enfant"
            value={relation}
            onChange={(e) => setRelation(e.target.value)}
            className="w-full field-lagoon px-3 py-2 text-sm"
          />
          <div className="flex flex-wrap gap-3 text-xs">
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={recevoir}
                onChange={(e) => setRecevoir(e.target.checked)}
              />
              Peut recevoir
            </label>
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={conduire}
                onChange={(e) => setConduire(e.target.checked)}
              />
              Peut conduire
            </label>
            <label className="flex items-center gap-1">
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
              className="btn-ghost px-3 py-1.5 text-xs"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="btn-lagoon px-3 py-1.5 text-xs font-semibold"
            >
              Ajouter
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setOuvert(true)}
          className="mt-1 text-xs font-medium text-teal-800 underline"
        >
          Ajouter un adulte autorisé
        </button>
      )}
      {erreur && <p className="mt-1 text-xs text-red-700">{erreur}</p>}
    </div>
  )
}
