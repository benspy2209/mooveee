// Retours de Stéphane du 27/12 (0067) : le calendrier scolaire du foyer,
// et les vacances qui en découlent pour le calendrier des trajets.

import { useEffect, useState } from 'react'
import { CalendarOff } from 'lucide-react'

import { supabase } from '@/lib/supabase'
import { messageErreur } from '@/lib/erreurs'
import { LIBELLE_CALENDRIER, jourBruxelles } from '@/lib/vacances'
import type { CalendrierScolaire, PeriodeVacances } from '@/lib/vacances'

const CARTE =
  'rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 text-sm text-[var(--forest)]'

/** Périodes de vacances du calendrier choisi par le foyer. */
export async function chargerVacances(
  householdId: string,
): Promise<Array<PeriodeVacances>> {
  const { data: foyer } = await supabase
    .from('households')
    .select('calendrier_scolaire')
    .eq('id', householdId)
    .maybeSingle()
  const calendrier = (foyer?.calendrier_scolaire ?? 'fwb') as CalendrierScolaire
  if (calendrier === 'aucun') return []
  const { data } = await supabase.rpc('school_holiday_periods', {
    p_calendrier: calendrier,
  })
  return data ?? []
}

/** Vacances du foyer connecté (vide tant que rien n'est chargé). */
export function useVacancesFoyer(householdId: string | null, cle = '') {
  return useVacancesFoyerEtat(householdId, cle).periodes
}

/** Même chose, avec `pret` : faux tant que les vacances du foyer ne sont
 * pas chargées (parcours simplifié du 29/12 : le calendrier attend avant
 * d'afficher les couleurs d'état). Un échec de chargement compte comme
 * chargé, pour ne jamais bloquer le calendrier. */
export function useVacancesFoyerEtat(householdId: string | null, cle = '') {
  const [periodes, setPeriodes] = useState<Array<PeriodeVacances>>([])
  const [charge, setCharge] = useState<string | null>(null)
  const cleChargement = `${householdId ?? ''}|${cle}`
  useEffect(() => {
    if (!householdId) return
    let actif = true
    void chargerVacances(householdId)
      .catch(() => [] as Array<PeriodeVacances>)
      .then((p) => {
        if (!actif) return
        setPeriodes(p)
        setCharge(cleChargement)
      })
    return () => {
      actif = false
    }
  }, [householdId, cle, cleChargement])
  return { periodes, pret: !householdId || charge === cleChargement }
}

const FORMAT_JOUR = new Intl.DateTimeFormat('fr-BE', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})

function jour(d: string) {
  return FORMAT_JOUR.format(new Date(`${d}T12:00:00Z`))
}

export function ReglageVacances({ householdId }: { householdId: string }) {
  const [calendrier, setCalendrier] = useState<CalendrierScolaire | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const periodes = useVacancesFoyer(householdId, calendrier ?? '')

  useEffect(() => {
    void supabase
      .from('households')
      .select('calendrier_scolaire')
      .eq('id', householdId)
      .maybeSingle()
      .then(({ data }) =>
        setCalendrier(
          (data?.calendrier_scolaire ?? 'fwb') as CalendrierScolaire,
        ),
      )
  }, [householdId])

  async function changer(valeur: CalendrierScolaire) {
    setMessage(null)
    const { error } = await supabase.rpc('set_household_school_calendar', {
      p_household: householdId,
      p_calendrier: valeur,
    })
    if (error) {
      setMessage(messageErreur(error))
      return
    }
    setCalendrier(valeur)
    setMessage('Enregistré.')
  }

  if (calendrier === null) return null
  const aujourdhui = jourBruxelles(new Date().toISOString())
  const prochaines = periodes.filter((p) => p.au >= aujourdhui).slice(0, 2)

  return (
    <section className={CARTE}>
      <h3 className="flex items-center gap-2 font-bold">
        <CalendarOff aria-hidden className="h-5 w-5" />
        Vacances scolaires
      </h3>
      <p className="mt-1 text-gray-700">
        Pendant les vacances, les trajets des activités sans conducteur restent
        en gris, sans rappel.
      </p>
      <label className="mt-3 block">
        <span className="sr-only">Calendrier scolaire du foyer</span>
        <select
          value={calendrier}
          onChange={(e) => void changer(e.target.value as CalendrierScolaire)}
          className="w-full rounded-xl border-[1.5px] border-[var(--bordure)] bg-white px-3 py-2"
        >
          {(Object.keys(LIBELLE_CALENDRIER) as Array<CalendrierScolaire>).map(
            (c) => (
              <option key={c} value={c}>
                {LIBELLE_CALENDRIER[c]}
              </option>
            ),
          )}
        </select>
      </label>
      {prochaines.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-gray-700">
          {prochaines.map((p) => (
            <li key={p.du}>
              {p.nom} :{' '}
              {p.du === p.au ? jour(p.du) : `du ${jour(p.du)} au ${jour(p.au)}`}
            </li>
          ))}
        </ul>
      )}
      {message && <p className="mt-2 text-gray-700">{message}</p>}
    </section>
  )
}
