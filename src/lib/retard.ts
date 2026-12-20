// Planche 56 : un retard annoncé se lit contre la marge d'arrivée de
// l'activité. Une estimation n'est jamais un engagement ; « hors marge »
// rend la décision aux adultes, l'application ne décide rien.

export interface LectureRetard {
  horsMarge: boolean
  texte: string
}

export const MARGE_PAR_DEFAUT_MIN = 10

export function lectureRetard(
  direction: 'aller' | 'retour',
  prevuIso: string,
  etaIso: string,
  margeMin: number | null,
): LectureRetard | null {
  const retard = Math.round(
    (new Date(etaIso).getTime() - new Date(prevuIso).getTime()) / 60_000,
  )
  if (!Number.isFinite(retard) || retard <= 0) return null

  if (direction === 'retour') {
    return {
      horsMarge: false,
      texte: `L’enfant attendra environ ${retard} min à la sortie. Prévenez l’adulte qui l’attend.`,
    }
  }
  const marge = margeMin ?? MARGE_PAR_DEFAUT_MIN
  if (retard <= marge) {
    return {
      horsMarge: false,
      texte: `Dans la marge : ${retard} min de retard sur ${marge} min de marge, l’enfant arrive encore avant le début.`,
    }
  }
  return {
    horsMarge: true,
    texte: `Hors marge : l’enfant arrivera environ ${retard - marge} min après le début. Prévenez le club et décidez avec la famille.`,
  }
}
