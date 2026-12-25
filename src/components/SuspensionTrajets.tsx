import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { PauseCircle } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/lib/auth'
import { LigneCarte } from '@/components/ui-mooveee'
import { messageErreur } from '@/lib/erreurs'
import { DEFAULT_HORIZON_DAYS, generateTripsForHousehold } from '@/lib/trips'

// Document unique (C), décision de Stéphane du 24/12 : « Suspendre mes
// trajets du … au … », réglé par le parent (0046). Le calendrier des
// vacances scolaires viendra à l'étape 2. Les trajets de ces jours-là ne
// sont plus générés ; ceux qui existent sans autre famille sont retirés,
// ceux qui concernent une autre famille restent à traiter à la main.

interface Pause {
  id: string
  starts_on: string
  ends_on: string
}

function dateCourte(jour: string): string {
  const [y, m, d] = jour.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('fr-BE', {
    timeZone: 'Europe/Brussels',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export function SuspensionTrajets({
  householdId,
  onChanged,
}: {
  householdId: string
  onChanged: () => void
}) {
  const { user } = useAuth()
  const [pauses, setPauses] = useState<Array<Pause>>([])
  const [du, setDu] = useState('')
  const [au, setAu] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  const charger = useCallback(async () => {
    const { data } = await supabase
      .from('household_trip_pauses')
      .select('id, starts_on, ends_on')
      .eq('household_id', householdId)
      .order('starts_on')
    setPauses(data ?? [])
  }, [householdId])

  useEffect(() => {
    void charger()
  }, [charger])

  async function regenerer(): Promise<string> {
    const bilan = await generateTripsForHousehold(
      householdId,
      DEFAULT_HORIZON_DAYS,
    )
    if (bilan.aTraiter > 0) {
      return `${bilan.aTraiter} trajet${bilan.aTraiter > 1 ? 's' : ''} de cette période concerne${bilan.aTraiter > 1 ? 'nt' : ''} une autre famille : ouvrez-le${bilan.aTraiter > 1 ? 's' : ''} dans le calendrier pour l’annuler ou le garder.`
    }
    return 'C’est noté : vos trajets de cette période sont retirés du calendrier.'
  }

  async function ajouter(e: FormEvent) {
    e.preventDefault()
    setErreur(null)
    setNote(null)
    if (!user || du === '' || au === '') return
    if (au < du) {
      setErreur('La date de fin doit suivre la date de début.')
      return
    }
    setEnvoi(true)
    const { error } = await supabase.from('household_trip_pauses').insert({
      household_id: householdId,
      starts_on: du,
      ends_on: au,
      created_by: user.id,
    })
    if (error) {
      setErreur(messageErreur(error))
      setEnvoi(false)
      return
    }
    try {
      setNote(await regenerer())
    } catch (err) {
      setErreur(err instanceof Error ? err.message : messageErreur(null))
    }
    setDu('')
    setAu('')
    setEnvoi(false)
    void charger()
    onChanged()
  }

  async function reprendre(id: string) {
    setErreur(null)
    setNote(null)
    setEnvoi(true)
    const { error } = await supabase
      .from('household_trip_pauses')
      .delete()
      .eq('id', id)
    if (error) {
      setErreur(messageErreur(error))
      setEnvoi(false)
      return
    }
    try {
      await regenerer()
      setNote('Suspension levée : les trajets de cette période sont revenus.')
    } catch (err) {
      setErreur(err instanceof Error ? err.message : messageErreur(null))
    }
    setEnvoi(false)
    void charger()
    onChanged()
  }

  const champ = 'mt-1 w-full field-lagoon px-3 py-2 text-sm'
  return (
    <section aria-labelledby="suspension" className="space-y-3">
      <h2 id="suspension" className="text-lg font-bold text-[var(--forest)]">
        Suspendre mes trajets
      </h2>
      {pauses.map((p) => (
        <div key={p.id}>
          <LigneCarte
            icone={PauseCircle}
            teinte="soleil"
            titre={`Du ${dateCourte(p.starts_on)} au ${dateCourte(p.ends_on)}`}
            sousTitre="Aucun trajet n’est prévu pendant cette période."
            statut="attente"
            libelleStatut="suspendu"
          />
          <div className="mt-1 flex justify-end px-2">
            <button
              type="button"
              disabled={envoi}
              onClick={() => void reprendre(p.id)}
              className="text-sm text-gray-600 underline"
            >
              Lever la suspension
            </button>
          </div>
        </div>
      ))}
      <form
        onSubmit={(e) => void ajouter(e)}
        className="space-y-3 rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4"
      >
        <p className="text-sm text-gray-600">
          Vacances, voyage, stage : aucun trajet de vos activités n’est prévu
          pendant ces dates.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-medium text-gray-700">
            Du
            <input
              required
              type="date"
              value={du}
              onChange={(e) => setDu(e.target.value)}
              className={champ}
            />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Au
            <input
              required
              type="date"
              value={au}
              min={du || undefined}
              onChange={(e) => setAu(e.target.value)}
              className={champ}
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={envoi}
          className="btn-lagoon px-4 py-2 text-sm font-semibold"
        >
          {envoi ? 'Un instant…' : 'Suspendre mes trajets'}
        </button>
        {note && <p className="text-sm text-[var(--forest)]">{note}</p>}
        {erreur && <p className="text-sm text-red-700">{erreur}</p>}
      </form>
    </section>
  )
}
