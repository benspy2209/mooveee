import { useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute, useSearch } from '@tanstack/react-router'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import {
  ArrowLeftRight,
  CircleCheck,
  MessageCircle,
  Send,
  ShieldAlert,
  TriangleAlert,
  UserX,
} from 'lucide-react'
import {
  BoutonBas,
  Etiquette,
  LigneCarte,
  Pastille,
  TitreEcran,
} from '@/components/ui-mooveee'
import type { LucideIcon } from 'lucide-react'

import type { FormEvent } from 'react'
import type { Database } from '@/types/database'
import { messageErreur } from '@/lib/erreurs'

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

// Pastille de chaque catégorie (planche 65).
const ICONE_CATEGORIE: Record<string, LucideIcon> = {
  securite_enfant: TriangleAlert,
  mauvaise_remise: ArrowLeftRight,
  statut_errone: CircleCheck,
  comportement_adulte: UserX,
  autre: MessageCircle,
}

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
      setErreur(messageErreur(error))
      return
    }
    setEnvoye(true)
    setCategorie('')
    setMineur(false)
    setTexte('')
    void charger()
  }

  return (
    <main className="min-h-screen px-4 py-6">
      <div className="mx-auto w-full max-w-lg space-y-5">
        <TitreEcran
          titre="Signaler"
          sousTitre="Accessible depuis toute fiche"
        />

        <p className="rounded-2xl border-[1.5px] border-[#f2b8a6] bg-[var(--peche-douce)] p-4 text-sm text-[var(--forest)]">
          <strong>Un enfant est en danger maintenant ?</strong> Appelez le{' '}
          <a href="tel:112" className="font-bold underline">
            112
          </a>
          . Mooveee n’est pas un service d’urgence.
        </p>

        {envoye ? (
          <div className="rounded-2xl border-[1.5px] border-[var(--turquoise)] bg-[var(--menthe)] p-4 text-sm text-[var(--forest)]">
            <p className="flex items-center gap-2 font-bold">
              <CircleCheck aria-hidden className="h-5 w-5" />
              Votre signalement est enregistré.
            </p>
            <p className="mt-2">
              Une personne de l’équipe Mooveee le lit et vous recontacte. Aucune
              décision n’est prise automatiquement. Le trajet concerné et son
              historique ne sont ni modifiés ni effacés.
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
          <form onSubmit={(e) => void envoyer(e)} className="space-y-5">
            {trajet && (
              <p className="text-sm text-gray-600">
                Ce signalement sera rattaché au trajet que vous avez ouvert.
              </p>
            )}

            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-gray-700">
                De quoi s’agit-il ?
              </legend>
              <div className="space-y-3">
                {CATEGORIES.map((c) => {
                  const Icone = ICONE_CATEGORIE[c.value] ?? ShieldAlert
                  return (
                    <label
                      key={c.value}
                      className={`flex w-full cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] bg-[var(--carte)] px-4 py-3.5 has-[:checked]:border-[var(--turquoise)] has-[:checked]:bg-[var(--menthe)] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--turquoise)] ${
                        c.value === 'securite_enfant'
                          ? 'border-[#f2b8a6]'
                          : 'border-[var(--bordure)]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="categorie"
                        value={c.value}
                        checked={categorie === c.value}
                        onChange={() => choisirCategorie(c.value)}
                        className="sr-only"
                      />
                      <Pastille
                        icone={Icone}
                        teinte={
                          c.value === 'securite_enfant' ? 'peche' : 'creme'
                        }
                      />
                      <span className="min-w-0 flex-1 font-bold leading-snug text-[var(--forest)]">
                        {c.label}
                      </span>
                      {categorie === c.value && (
                        <CircleCheck
                          aria-hidden
                          className="h-6 w-6 shrink-0 text-[var(--valide)]"
                        />
                      )}
                    </label>
                  )
                })}
              </div>
            </fieldset>

            <label className="flex items-start gap-3 rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 text-sm text-gray-800">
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
                className="block text-sm font-semibold text-gray-700"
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
              <p className="rounded-2xl bg-red-50 p-3 text-sm text-red-800">
                {erreur}
              </p>
            )}

            <BoutonBas
              type="submit"
              icone={Send}
              disabled={envoi || !categorie || texte.trim() === ''}
            >
              {envoi ? 'Envoi…' : 'Envoyer le signalement'}
            </BoutonBas>
          </form>
        )}

        {mesSignalements.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[var(--forest)]">
              Mes signalements
            </h2>
            {mesSignalements.map((s) => (
              <LigneCarte
                key={s.id}
                icone={ShieldAlert}
                teinte="creme"
                titre={
                  CATEGORIES.find((c) => c.value === s.category)?.label ??
                  (s.category === 'suppression_compte'
                    ? 'Suppression du compte'
                    : s.category)
                }
                sousTitre={new Date(s.created_at).toLocaleString('fr-BE', {
                  timeZone: 'Europe/Brussels',
                  day: 'numeric',
                  month: 'long',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                droite={
                  <Etiquette
                    teinte={
                      s.status === 'ouvert' || s.status === 'en_cours'
                        ? 'soleil'
                        : 'menthe'
                    }
                  >
                    {LIBELLE_STATUT[s.status]}
                  </Etiquette>
                }
              />
            ))}
          </section>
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
