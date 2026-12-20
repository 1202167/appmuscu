// Service worker: network first, cache as offline fallback.
// Compiled to dist/sw.js: it must sit at the site root to control the whole app.

const sw = self as unknown as ServiceWorkerGlobalScope
const CACHE = 'appmuscu-v7'

// Everything the app needs to start offline. Keep in sync with js/ (any file
// fetched online is cached too, so a missing entry only matters on first use).
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './manifest.json',
  './icon.png',
  './js/actions.js',
  './js/dialogs.js',
  './js/gestures.js',
  './js/html.js',
  './js/import.js',
  './js/layout.js',
  './js/main.js',
  './js/pdf.js',
  './js/render.js',
  './js/state.js',
  './js/store.js',
  './js/types.js',
  './js/util.js',
]

sw.addEventListener('install', e =>
  e.waitUntil(
    caches
      .open(CACHE)
      .then(c => c.addAll(ASSETS))
      .then(() => sw.skipWaiting()),
  ),
)

sw.addEventListener('activate', e =>
  e.waitUntil(
    caches
      .keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => sw.clients.claim()),
  ),
)

sw.addEventListener('fetch', e => {
  const req = e.request
  if (req.method !== 'GET' || new URL(req.url).origin !== sw.location.origin) return
  e.respondWith(
    (async () => {
      try {
        const res = await fetch(req)
        if (res.ok) {
          const copy = res.clone()
          e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy)))
        }
        return res
      } catch {
        const hit = (await caches.match(req)) ?? (req.mode === 'navigate' ? await caches.match('./index.html') : undefined)
        return hit ?? Response.error()
      }
    })(),
  )
})
