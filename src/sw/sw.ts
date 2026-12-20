// The build supplies the complete file list and a version based on its contents.
declare const CACHE: string
declare const ASSETS: string[]
const sw = self as unknown as ServiceWorkerGlobalScope
const scope = sw.registration.scope
const scopePath = new URL(scope).pathname

async function populate(): Promise<void> {
  const cache = await caches.open(CACHE)
  // addAll is atomic. Keep the previous worker if any download fails.
  await cache.addAll(ASSETS.map(path => new Request(new URL(path, scope), { cache: 'reload', redirect: 'error' })))
}

sw.addEventListener('install', e => e.waitUntil(populate().then(() => sw.skipWaiting())))

sw.addEventListener('activate', e =>
  e.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter(k => k.startsWith('appmuscu-') && k !== CACHE).map(k => caches.delete(k)))
    await sw.clients.claim()
  })()),
)

// Serve the installed version immediately, even when the network hangs or returns an error.
sw.addEventListener('fetch', e => {
  const req = e.request
  if (req.method !== 'GET' || !req.url.startsWith(scope)) return
  const path = new URL(req.url).pathname.slice(scopePath.length) || 'index.html'
  if (!ASSETS.includes(path)) return
  e.respondWith((async () => {
    const hit = await caches.match(new URL(path, scope).href, { cacheName: CACHE }).catch(() => undefined)
    return hit ?? fetch(req)
  })())
})

// A home-screen installation can have separate storage from the browser.
// Verify the files here and repair an evicted cache when connectivity returns.
sw.addEventListener('message', e => {
  if (e.data !== 'check-offline') return
  e.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE)
      const urls = new Set((await cache.keys()).map(req => req.url))
      if (ASSETS.some(path => !urls.has(new URL(path, scope).href))) await populate()
      e.source?.postMessage('offline-ready')
    } catch {
      e.source?.postMessage('offline-unavailable')
    }
  })())
})
