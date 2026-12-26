// Nombre de remises qui restent à déclarer sur un trajet.
// Stéphane, 26/12 : l'enfant du conducteur reste avec son parent, il n'a
// aucune remise à déclarer. Seuls comptent les enfants des autres foyers.
// Une remise (déclarée ou confirmée) dépose l'enfant ; une arrivée
// finale clôt tout le trajet.
export interface EnfantABord {
  trip_id: string
  child_id: string
}

export interface EvenementRemise {
  trip_id: string
  child_id: string | null
  kind: string
}

export function remisesRestantes(
  tripId: string,
  aBord: ReadonlyArray<EnfantABord>,
  evenements: ReadonlyArray<EvenementRemise>,
  enfantsDuConducteur: ReadonlySet<string>,
): number {
  const duTrajet = evenements.filter((e) => e.trip_id === tripId)
  if (duTrajet.some((e) => e.kind === 'arrivee_finale')) return 0
  const deposes = new Set(
    duTrajet
      .filter((e) => e.kind === 'remise_declaree' || e.kind === 'remise_confirmee')
      .map((e) => e.child_id),
  )
  return aBord.filter(
    (c) =>
      c.trip_id === tripId &&
      !enfantsDuConducteur.has(c.child_id) &&
      !deposes.has(c.child_id),
  ).length
}
