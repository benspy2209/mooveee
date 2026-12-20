// Planche 67 : comparer le plan en vigueur et la modification proposée.
// On dit en toutes lettres ce qui change, une couleur seule ne suffit pas
// (planche 79). Logique pure, testée dans proposition.test.ts.

export interface ChampsProposition {
  pickup_label: string
  pickup_at: string
  relay_label: string | null
  relay_at: string | null
  relay_adult: string | null
  dropoff_label: string
  receiver_name: string
  booster: string
  emergency: string
  note: string | null
}

// Même ordre et mêmes libellés que le récapitulatif de la demande.
const RUBRIQUES: Array<[string, Array<keyof ChampsProposition>]> = [
  ['Prise en charge', ['pickup_label', 'pickup_at']],
  ['Relais', ['relay_label', 'relay_at', 'relay_adult']],
  ['Arrivée', ['dropoff_label']],
  ['Adulte qui reçoit l’enfant', ['receiver_name']],
  ['Siège', ['booster']],
  ['En cas d’urgence', ['emergency']],
  ['Note', ['note']],
]

function egal(
  champ: keyof ChampsProposition,
  a: string | null,
  b: string | null,
): boolean {
  // Une même heure peut revenir écrite « Z » ou « +00:00 ».
  if (champ.endsWith('_at') && a && b) {
    return new Date(a).getTime() === new Date(b).getTime()
  }
  return (a ?? '').trim() === (b ?? '').trim()
}

export function changementsProposition(
  avant: ChampsProposition,
  apres: ChampsProposition,
): Array<string> {
  return RUBRIQUES.filter(([, champs]) =>
    champs.some((c) => !egal(c, avant[c], apres[c])),
  ).map(([libelle]) => libelle)
}
