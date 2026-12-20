import { useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute, useSearch } from '@tanstack/react-router'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'

import type { FormEvent } from 'react'
import type { Database } from '@/types/database'

// Signalement (planche 54, Doc1 §10). Règles du projet :
// - tout signalement impliquant un mineur passe par un humain, jamais par
//   une résolution automatique : cet écran enregistre, il ne décide rien ;
// - l'auteur ne choisit pas le statut (policy reports_insert, 0030) ;
// - Mooveee n'est pas un service d'urgence : le 112 est rappelé en tête.
// Personne d'autre que l'auteur ne lit le signalement depuis
// l'application : il est traité par l'équipe Mooveee (opérateur).

type ReportStatus = Database['public']['Enums']['report_status']

export const Route = createFileRoute('/_authed/signaler')({
  validateSearch: (search: Record<string, unknown>) => ({
    trajet: typeof search.trajet === 'string' ? search.trajet : undefined,
  }),
  component: SignalerPage,
})

const CATEGORIES = [
  {
    value: 'securite_enfant',
    label: 'La sécurité d’un enfant',
    mineur: true,
  },
  {
    value: 'mauvaise_remise',
    label: 'Une remise qui ne s’est pas passée comme prévu',
    mineur: true,
  },
  {
    value: 'statut_errone',
    label: 'Un statut de trajet erroné',
    mineur: false,
  },
  {
    value: 'comportement_adulte',
    label: 'Le comportement d’un adulte',
    mineur: false,
  },
  { value: 'autre', label: 'Autre chose', mineur: false },
] as const

const LIBELLE_STATUT: Record<ReportStatus, string> = {
  ouvert: 'Reçu',
  en_cours: 'En cours de traitement',
  resolu: 'Traité',
  clos: 'Clos',
}

interface MonSignalement {
  id: string
  category: string
  status: ReportStatus
  created_at: string
}

function SignalerPage() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const { trajet } = useSearch({ from: '/_authed/signaler' })

  const [categorie, setCategorie] = useState<string>('')
  const [mineur, setMineur] = useState(false)
  const [texte, setTexte] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoye, setEnvoye] = useState(false)
  const [mesSignalements, setMesSignalements] = useState<Array<MonSignalement>>(
    [],
  )

  const charger = useCallback(async () => {
    if (!userId) return
    const { data } = await supabase
      .from('reports')
      .select('id, category, status, created_at')
      .eq('reporter_id', userId)
      .order('created_at', { ascending: false })
      .limit(20)
    setMesSignalements(data ?? [])
  }, [userId])

  useEffect(() => {
    void charger()
  }, [charger])

  function choisirCategorie(value: string) {
    setCategorie(value)
    // Une catégorie qui touche un enfant coche la case ; le parent peut
    // aussi la cocher pour les autres. On ne la décoche jamais à sa place.
    if (CATEGORIES.find((c) => c.value === value)?.mineur) setMineur(true)
  }

  async function envoyer(event: FormEvent) {
    event.preventDefault()
    if (!userId || !categorie || texte.trim() === '') return
    setErreur(null)
    setEnvoi(true)
    const { error } = await supabase.from('reports').insert({
      reporter_id: userId,
      trip_id: trajet ?? null,
      category: categorie,
      body: texte.trim(),
      involves_minor: mineur,
    })
    setEnvoi(false)
    if (error) {
      setErreur(error.message)
      return
    }
    setEnvoye(true)
    setCategorie('')
    setMineur(false)
    setTexte('')
    void charger()
  }

  return (
    <main className="min-h-screen px-4 py-8">
      <div className="mx-auto w-full max-w-lg space-y-6">
        <div className="island-shell rounded-3xl p-8">
          <h1 className="display-title text-2xl font-semibold">
            Signaler un problème
          </h1>

          <p className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-900">
            <strong>Un enfant est en danger maintenant ?</strong> Appelez le{' '}
            <a href="tel:112" className="font-semibold underline">
              112
            </a>
            . Mooveee n’est pas un service d’urgence.
          </p>

          {envoye ? (
            <div className="mt-5 rounded-md bg-green-50 p-4 text-sm text-green-900">
              <p className="font-medium">Votre signalement est enregistré.</p>
              <p className="mt-1">
                Une personne de l’équipe Mooveee le lit et vous recontacte.
                Aucune décision n’est prise automatiquement. Le trajet concerné
                et son historique ne sont ni modifiés ni effacés.
              </p>
              <button
                type="button"
                onClick={() => setEnvoye(false)}
                className="mt-3 btn-ghost px-3.5 py-1.5 text-sm"
              >
                Faire un autre signalement
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void envoyer(e)} className="mt-5 space-y-5">
              {trajet && (
                <p className="text-sm text-gray-600">
                  Ce signalement sera rattaché au trajet que vous avez ouvert.
                </p>
              )}

              <fieldset>
                <legend className="text-sm font-medium text-gray-700">
                  De quoi s’agit-il ?
                </legend>
                <div className="mt-2 space-y-2">
                  {CATEGORIES.map((c) => (
                    <label
                      key={c.value}
                      className="flex cursor-pointer items-center gap-3 rounded-xl border border-gray-200 px-3 py-2.5 text-sm"
                    >
                      <input
                        type="radio"
                        name="categorie"
                        value={c.value}
                        checked={categorie === c.value}
                        onChange={() => choisirCategorie(c.value)}
                      />
                      {c.label}
                    </label>
                  ))}
                </div>
              </fieldset>

              <label className="flex items-start gap-3 text-sm text-gray-800">
                <input
                  type="checkbox"
                  checked={mineur}
                  onChange={(e) => setMineur(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Un enfant est concerné. Votre signalement sera traité en
                  priorité par une personne, jamais automatiquement.
                </span>
              </label>

              <div>
                <label
                  htmlFor="signalement-texte"
                  className="block text-sm font-medium text-gray-700"
                >
                  Que s’est-il passé ?
                </label>
                <textarea
                  id="signalement-texte"
                  rows={5}
                  maxLength={1000}
                  value={texte}
                  onChange={(e) => setTexte(e.target.value)}
                  className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
                />
                <p className="mt-1 text-xs text-gray-500">
                  Décrivez les faits, le jour et l’heure. Inutile d’ajouter des
                  informations de santé ou des détails sur l’enfant qui ne sont
                  pas nécessaires pour comprendre.
                </p>
              </div>

              {erreur && (
                <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
                  Une erreur est survenue : {erreur}
                </p>
              )}

              <button
                type="submit"
                disabled={envoi || !categorie || texte.trim() === ''}
                className="w-full btn-lagoon px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
              >
                {envoi ? 'Envoi…' : 'Envoyer le signalement'}
              </button>
            </form>
          )}
        </div>

        {mesSignalements.length > 0 && (
          <div className="island-shell rounded-3xl p-8">
            <h2 className="text-sm font-medium text-gray-700">
              Mes signalements
            </h2>
            <ul className="mt-2 divide-y divide-gray-100">
              {mesSignalements.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between gap-3 py-2.5 text-sm"
                >
                  <span>
                    {CATEGORIES.find((c) => c.value === s.category)?.label ??
                      (s.category === 'suppression_compte'
                        ? 'Suppression du compte'
                        : s.category)}
                    <span className="block text-xs text-gray-500">
                      {new Date(s.created_at).toLocaleString('fr-BE', {
                        timeZone: 'Europe/Brussels',
                        day: 'numeric',
                        month: 'long',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-700">
                    {LIBELLE_STATUT[s.status]}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="text-center text-sm">
          <Link to="/semaine" className="text-gray-600 underline">
            Retour au calendrier
          </Link>
        </p>
      </div>
    </main>
  )
}
