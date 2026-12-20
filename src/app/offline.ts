const unavailable = 'Mode hors connexion indisponible. Rouvrez l’app avec Internet pour réessayer.'
export let offlineStatus = 'Préparation du mode hors connexion…'

function showStatus(message: string): void {
  offlineStatus = message
  const label = document.getElementById('offlineStatus')
  if (label) label.textContent = message
}

export function prepareOffline(): void {
  if (!('serviceWorker' in navigator)) {
    showStatus('Mode hors connexion non pris en charge par ce navigateur.')
    return
  }
  const workers = navigator.serviceWorker
  const check = () => workers.controller?.postMessage('check-offline')
  workers.addEventListener('controllerchange', check)
  workers.addEventListener('message', e => {
    if (e.source !== workers.controller) return
    if (e.data === 'offline-ready') showStatus('Séances disponibles hors connexion')
    if (e.data === 'offline-unavailable') showStatus(unavailable)
  })

  async function register(): Promise<void> {
    check()
    try {
      const registration = await workers.register('./sw.js', { updateViaCache: 'none' })
      const installing = registration.installing
      installing?.addEventListener('statechange', () => {
        if (installing.state === 'redundant' && !workers.controller) showStatus(unavailable)
      })
      if (!installing && !registration.active && !registration.waiting) showStatus(unavailable)
    } catch {
      if (!workers.controller) showStatus(unavailable)
    }
  }

  addEventListener('online', register)
  void register()
}
