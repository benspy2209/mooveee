// Un besoin = l'aller et le retour d'un même enfant le même jour
// (défaut signalé par le porteur : deux demandes indépendantes faisaient
// croire le besoin résolu quand une seule place était obtenue).
// Regroupement à l'affichage, côté parent demandeur : aucune donnée
// nouvelle ne circule. Testé dans besoins.test.ts.

export type StatutDemande =
  'en_attente' | 'en_discussion' | 'accepte' | 'refuse' | 'annule' | 'expire'

export interface DemandeBesoin {
  id: string
  child_id: string
  direction: 'aller' | 'retour' | null
  jour: string | null // AAAA-MM-JJ, calendrier bruxellois
  status: StatutDemande
}

export interface Besoin<T extends DemandeBesoin> {
  cle: string
  demandes: Array<T> // aller avant retour
}

export function regrouperBesoins<T extends DemandeBesoin>(
  demandes: Array<T>,
): Array<Besoin<T>> {
  const besoins: Array<Besoin<T>> = []
  const parCle = new Map<string, Besoin<T>>()
  for (const r of demandes) {
    // Une demande annulée ne fait plus partie du besoin, et une demande
    // dont le trajet n'est plus lisible ne peut pas être appariée.
    const appariable = r.direction !== null && r.jour !== null
    const cle = appariable ? `${r.child_id}|${r.jour}` : `seule|${r.id}`
    const existant = parCle.get(cle)
    const dejaMemeSens =
      existant?.demandes.some((x) => x.direction === r.direction) ?? false
    if (existant && !dejaMemeSens) {
      existant.demandes.push(r)
      existant.demandes.sort((a, b) =>
        a.direction === b.direction ? 0 : a.direction === 'aller' ? -1 : 1,
      )
      continue
    }
    const nouveau = { cle: existant ? `${cle}|${r.id}` : cle, demandes: [r] }
    if (!existant) parCle.set(cle, nouveau)
    besoins.push(nouveau)
  }
  return besoins
}

export type CodeBesoin = 'obtenu' | 'partiel' | 'en_attente' | 'a_trouver'

export function etatBesoin(b: Besoin<DemandeBesoin>): {
  code: CodeBesoin
  obtenues: number
  total: number
} {
  const total = b.demandes.length
  const obtenues = b.demandes.filter((r) => r.status === 'accepte').length
  // En attente de réponse ou en discussion : rien n'est réservé, mais le
  // besoin n'est pas perdu.
  const enAttente = b.demandes.filter(
    (r) => r.status === 'en_attente' || r.status === 'en_discussion',
  ).length
  if (obtenues === total) return { code: 'obtenu', obtenues, total }
  if (obtenues + enAttente < total)
    return { code: 'a_trouver', obtenues, total }
  if (obtenues > 0) return { code: 'partiel', obtenues, total }
  return { code: 'en_attente', obtenues, total }
}

export const LIBELLE_BESOIN: Record<CodeBesoin, string> = {
  obtenu: 'Aller et retour assurés',
  partiel: 'Un trajet sur deux assuré',
  en_attente: 'En cours, rien de réservé',
  a_trouver: 'Il reste un trajet à trouver',
}
