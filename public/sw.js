// Service worker : installabilité et notifications sur le téléphone, AUCUN cache.
//
// Chrome ne propose « Installer l'application » que si un service worker
// gère l'événement fetch. Celui-ci se contente de laisser passer les
// requêtes : rien n'est mis en cache, délibérément.
//
// Pourquoi aucun cache : l'application affiche des trajets d'enfants,
// des demandes en attente et des membres de hub. Servir une version
// périmée de ces écrans serait pire que ne rien afficher — un parent
// pourrait croire qu'une place est libre alors qu'elle ne l'est plus.
// Le mode hors ligne, s'il est voulu un jour, demandera une décision
// explicite sur ce qui peut être conservé sur l'appareil, et un passage
// par l'analyse de protection des données.
//
// skipWaiting + clients.claim : une nouvelle version remplace
// immédiatement l'ancienne, pour ne jamais laisser un ancien worker
// décider du comportement.

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', () => {
  // Pas de respondWith : le navigateur fait sa requête réseau normale.
})

// Lot 0 (étape 2) : notifications sur le téléphone (Web Push).
// Le serveur envoie { title, body, url, tag } chiffré pour cet appareil.
// Rien n'est stocké ici : on affiche, puis on ouvre la bonne page au
// toucher. L'application relit toujours l'état réel depuis la base.
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  const title = data.title || 'Mooveee'
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      tag: data.tag,
      icon: '/icones/icone-192.png',
      badge: '/icones/icone-192.png',
      data: { url: data.url || '/notifications' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(
    (event.notification.data && event.notification.data.url) ||
      '/notifications',
    self.location.origin,
  ).href
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((fenetres) => {
        for (const f of fenetres) {
          if (f.url.startsWith(self.location.origin) && 'focus' in f) {
            return f.focus().then(() => f.navigate(url))
          }
        }
        return self.clients.openWindow(url)
      }),
  )
})
