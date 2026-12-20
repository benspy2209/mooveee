import { useState } from 'react'
import { Navigate, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Check, IdCard } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { BoutonBas, Illustration, TitreEcran } from '@/components/ui-mooveee'

import type { FormEvent } from 'react'

export const Route = createFileRoute('/_authed/bienvenue')({
  component: BienvenuePage,
})

function BienvenuePage() {
  const { profile, createProfile } = useAuth()
  const navigate = useNavigate()
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (profile) {
    return <Navigate to="/foyer" />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSubmitting(true)

    const result = await createProfile(firstName, lastName)
    if (result.error) {
      setError(result.error)
      setSubmitting(false)
      return
    }
    void navigate({ to: '/foyer' })
  }

  return (
    <main className="min-h-screen px-4 py-8">
      <form
        onSubmit={handleSubmit}
        className="mx-auto w-full max-w-lg space-y-4"
      >
        <TitreEcran
          titre="Bienvenue"
          sousTitre="Pour terminer votre inscription, indiquez votre prénom."
        />

        <div>
          <label
            htmlFor="first-name"
            className="block text-sm font-semibold text-[var(--forest)]"
          >
            Prénom
          </label>
          <input
            id="first-name"
            type="text"
            required
            autoComplete="given-name"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            className="mt-1 w-full field-lagoon px-4 py-3 text-base"
          />
        </div>

        <div>
          <label
            htmlFor="last-name"
            className="block text-sm font-semibold text-[var(--forest)]"
          >
            Nom <span className="font-normal text-gray-500">(optionnel)</span>
          </label>
          <input
            id="last-name"
            type="text"
            autoComplete="family-name"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            className="mt-1 w-full field-lagoon px-4 py-3 text-base"
          />
        </div>

        {error && (
          <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
            Une erreur est survenue : {error}
          </p>
        )}

        <Illustration icone={IdCard} teinte="lavande" />

        <BoutonBas
          type="submit"
          icone={Check}
          disabled={submitting || firstName.trim() === ''}
        >
          {submitting ? 'Création en cours…' : 'Continuer'}
        </BoutonBas>
      </form>
    </main>
  )
}
