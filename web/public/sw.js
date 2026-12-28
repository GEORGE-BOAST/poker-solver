// Offline support: keeps the app and every solution you have opened on this device.
// - the app's own files: saved as they load; the page itself is fetched fresh when online
// - solved flops and the list of them: fresh when online (a flop gains turn and river cards
//   when it is solved again), the saved copy when not
const SHELL = 'shell-v1'
const DATA = 'data-v1'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== DATA).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

async function networkFirst(cacheName, request, key = request) {
  const cache = await caches.open(cacheName)
  try {
    const res = await fetch(request)
    if (res.ok) cache.put(key, res.clone())
    return res
  } catch (err) {
    const saved = await cache.match(key)
    if (saved) return saved
    throw err
  }
}

async function cacheFirst(cacheName, request) {
  const cache = await caches.open(cacheName)
  const saved = await cache.match(request.url)
  if (saved) return saved
  const res = await fetch(request)
  if (res.ok) cache.put(request.url, res.clone())
  return res
}

self.addEventListener('fetch', (e) => {
  const { request } = e
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin) return
  if (url.pathname === '/api/record' || url.pathname === '/api/library') e.respondWith(networkFirst(DATA, request, request.url))
  else if (url.pathname.startsWith('/api/')) return
  else if (url.pathname.startsWith('/assets/')) e.respondWith(cacheFirst(SHELL, request))
  else if (request.mode === 'navigate') e.respondWith(networkFirst(SHELL, request, '/'))
  else e.respondWith(networkFirst(SHELL, request, request.url))
})
