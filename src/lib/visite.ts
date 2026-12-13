// La visite de découverte est proposée une seule fois par navigateur.
// Aucune donnée personnelle : un simple drapeau local.

const KEY = 'mooveee:visite-vue'

export function visiteDejaVue(): boolean {
  try {
    return window.localStorage.getItem(KEY) === '1'
  } catch {
    // Stockage refusé : on ne harcèle pas, on considère la visite vue.
    return true
  }
}

export function marquerVisiteVue(): void {
  try {
    window.localStorage.setItem(KEY, '1')
  } catch {
    // Rien à faire.
  }
}
