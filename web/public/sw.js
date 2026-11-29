/* CYPHER service worker — PWA shell + notifications + forced asset refresh */
const CACHE_PREFIX = 'cypher-pwa'
const SHELL_CACHE = CACHE_PREFIX + '-shell-v1'
const ASSET_CACHE = CACHE_PREFIX + '-assets-v1'
const LEGACY_PREFIXES = ['newgen-chat-pwa', 'cypher-pwa']

const SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/apple-touch-icon.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
]

self.addEventListener('install', event => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE)
      await Promise.all(
        SHELL_URLS.map(url =>
          cache.add(url).catch(() => undefined),
        ),
      )
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(
        names
          .filter(name => {
            const isOurs = LEGACY_PREFIXES.some(p => name.startsWith(p))
            return isOurs && name !== SHELL_CACHE && name !== ASSET_CACHE
          })
          .map(name => caches.delete(name)),
      )
      await self.clients.claim()
      const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of clientsList) {
        client.postMessage({ type: 'CYPHER_SW_UPDATED', version: 'v1' })
      }
    })(),
  )
})

async function networkFirst(request, cacheName) {
  try {
    const response = await fetch(request, { cache: 'no-store' })
    if (response && response.ok) {
      const cache = await caches.open(cacheName)
      await cache.put(request, response.clone())
    }
    return response
  } catch {
    const cached = await caches.match(request)
    if (cached) return cached
    throw new Error('offline')
  }
}

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/auth/v1/') ||
    url.pathname.startsWith('/rest/v1/') ||
    url.pathname.startsWith('/realtime/') ||
    url.pathname.startsWith('/storage/v1/')
  ) {
    return
  }

  // Always try network first for manifest + icons so name/favicon can refresh
  if (
    url.pathname === '/manifest.webmanifest' ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/apple-touch-icon.png' ||
    url.pathname === '/favicon.svg' ||
    url.pathname === '/favicon.ico'
  ) {
    event.respondWith(networkFirst(request, SHELL_CACHE))
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request)
          if (response.ok) {
            const cache = await caches.open(SHELL_CACHE)
            await cache.put('/index.html', response.clone())
          }
          return response
        } catch {
          return (
            (await caches.match('/index.html')) ||
            (await caches.match('/')) ||
            new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } })
          )
        }
      })(),
    )
    return
  }

  const isStatic =
    url.pathname.startsWith('/assets/') ||
    SHELL_URLS.includes(url.pathname)

  if (!isStatic) return

  event.respondWith(
    (async () => {
      try {
        const response = await fetch(request)
        if (response.ok) {
          const cache = await caches.open(ASSET_CACHE)
          await cache.put(request, response.clone())
        }
        return response
      } catch {
        const cached = await caches.match(request)
        if (cached) return cached
        return new Response('', { status: 504 })
      }
    })(),
  )
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const target = (event.notification && event.notification.data && event.notification.data.url) || '/app'
  event.waitUntil(
    (async () => {
      const all = await clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of all) {
        if ('focus' in client) {
          await client.focus()
          if ('navigate' in client) {
            try { await client.navigate(target) } catch { /* ignore */ }
          }
          return
        }
      }
      await clients.openWindow(target)
    })(),
  )
})

self.addEventListener('push', event => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : 'New message' }
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'CYPHER', {
      body: data.body || 'New message',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url: data.url || '/app' },
    }),
  )
})
