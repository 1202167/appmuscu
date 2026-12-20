import { installActions } from './actions.js'
import { installGestures } from './gestures.js'
import { render, tick } from './render.js'
import { $ } from './util.js'

installGestures()
installActions()
render()
setInterval(tick, 250)

// Page sizes depend on the screen: render again when it changes (rotation, window resize, split view).
// Not while an input has focus: re-rendering would drop it (and close the on-screen keyboard).
let frame = 0
let deferred = false
function relayout(): void {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => {
    const focused = document.activeElement
    if ((focused instanceof HTMLInputElement || focused instanceof HTMLSelectElement) && $('#app').contains(focused)) {
      deferred = true
      return
    }
    render()
  })
}
addEventListener('resize', relayout)
document.addEventListener('focusout', () => {
  if (!deferred) return
  deferred = false
  setTimeout(relayout)
})

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {})
