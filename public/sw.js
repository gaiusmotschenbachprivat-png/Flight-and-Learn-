// Service worker: makes World Flight installable and usable offline.
// Navigations are network-first (fresh deploys win), everything else cache-first.
// Map tiles/fonts from OpenFreeMap are cached too, so a running flight keeps its map when offline.
const CACHE = 'world-flight-v2'
const TILES = 'world-flight-tiles-v1'
const TILE_HOST = 'tiles.openfreemap.org'
const MAX_TILES = 3000
let puts = 0

async function trimTiles() {
  const c = await caches.open(TILES)
  const keys = await c.keys()
  for (let i = 0; i < keys.length - MAX_TILES; i++) await c.delete(keys[i])
}

function tileFetch(req) {
  const url = new URL(req.url)
  // TileJSON points at the current planet version: network-first
  if (url.pathname === '/planet') {
    return fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone()
          caches.open(TILES).then((c) => c.put(req, copy))
        }
        return res
      })
      .catch(() => caches.open(TILES).then((c) => c.match(req)))
  }
  return caches.open(TILES).then((c) =>
    c.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            c.put(req, res.clone())
            if (++puts % 200 === 0) trimTiles()
          }
          return res
        }),
    ),
  )
}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './manifest.webmanifest'])).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== TILES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const host = new URL(req.url).host
  if (host === TILE_HOST) {
    e.respondWith(tileFetch(req))
    return
  }
  if (new URL(req.url).origin !== self.location.origin) return
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put('./', copy))
          return res
        })
        .catch(() => caches.match('./')),
    )
    return
  }
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(req, copy))
          }
          return res
        }),
    ),
  )
})

// Tapping the landing notification brings the app back.
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return c.focus()
      return self.clients.openWindow('./')
    }),
  )
})
