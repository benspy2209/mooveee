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

function heureBxl(iso: string): string {
  return new Date(iso)
    .toLocaleTimeString('fr-BE', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Brussels',
    })
    .replace(':', 'h')
}

// Tests du 25/12 : « Départ : 11h35 → 12h05 » plutôt que « Prise en
// charge, Note ». Une ligne par changement, avant → après.
export function detailChangements(
  avant: ChampsProposition,
  apres: ChampsProposition,
): Array<string> {
  const lignes: Array<string> = []
  const diff = (c: keyof ChampsProposition) => !egal(c, avant[c], apres[c])
  if (diff('pickup_at'))
    lignes.push(
      `Départ : ${heureBxl(avant.pickup_at)} → ${heureBxl(apres.pickup_at)}`,
    )
  if (diff('pickup_label'))
    lignes.push(
      `Prise en charge : ${avant.pickup_label} → ${apres.pickup_label}`,
    )
  if (diff('relay_label') || diff('relay_at') || diff('relay_adult'))
    lignes.push(
      apres.relay_label
        ? `Relais : ${apres.relay_label}${apres.relay_at ? `, ${heureBxl(apres.relay_at)}` : ''}${apres.relay_adult ? `, avec ${apres.relay_adult}` : ''}`
        : 'Relais retiré',
    )
  if (diff('dropoff_label'))
    lignes.push(`Arrivée : ${avant.dropoff_label} → ${apres.dropoff_label}`)
  if (diff('receiver_name'))
    lignes.push(
      `Adulte qui reçoit l’enfant : ${avant.receiver_name} → ${apres.receiver_name}`,
    )
  if (diff('booster')) lignes.push('Siège : modifié')
  if (diff('emergency')) lignes.push('Contact d’urgence : modifié')
  if (diff('note'))
    lignes.push(apres.note ? `Note : ${apres.note}` : 'Note retirée')
  return lignes
}
