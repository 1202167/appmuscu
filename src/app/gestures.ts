import { render } from './render.js'
import { ui } from './state.js'
import { cur, save } from './store.js'
import { $, elementOf } from './util.js'

/**
 * Touch handling: no pinch zoom, no page scrolling, no double-tap zoom, plus swipes:
 * - from the left edge: back;
 * - horizontally: next/previous page, exercise, month or chart range;
 * - left on an exercise in the list: delete it;
 * - down in a dialog: close it.
 */
export function installGestures(): void {
  const active = { passive: false }
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(type, e => e.preventDefault(), active)

  document.addEventListener(
    'touchmove',
    e => {
      const t = elementOf(e.target)
      if (!e.cancelable || t?.closest('select')) return
      // A dialog taller than the screen (phone in landscape) may scroll.
      const dialog = t?.closest('dialog')
      if (dialog && dialog.scrollHeight > dialog.clientHeight) return
      e.preventDefault()
    },
    active,
  )

  let lastTouch = 0
  document.addEventListener(
    'touchend',
    e => {
      const now = Date.now()
      if (now - lastTouch < 300 && !elementOf(e.target)?.closest('input,select,textarea,button,label')) e.preventDefault()
      lastTouch = now
    },
    active,
  )

  let swipe: { x: number; y: number; t: Element; at: number } | null = null
  document.addEventListener(
    'touchstart',
    ev => {
      const t = elementOf(ev.target)
      if (!t || ev.touches.length !== 1 || (!$<HTMLDialogElement>('#modal').open && !t.closest('#app')) || t.closest('input,select,textarea,label')) {
        swipe = null
        return
      }
      const p = ev.touches[0]
      swipe = { x: p.clientX, y: p.clientY, t, at: Date.now() }
    },
    { passive: true },
  )
  document.addEventListener('touchcancel', () => (swipe = null), { passive: true })
  document.addEventListener(
    'touchend',
    ev => {
      const s = swipe
      swipe = null
      if (!s || !ev.changedTouches.length) return
      const p = ev.changedTouches[0], dx = p.clientX - s.x, dy = p.clientY - s.y
      const modal = $<HTMLDialogElement>('#modal')
      if (modal.open) {
        if (dy > 65 && dy > Math.abs(dx) * 1.5) {
          modal.close('cancel')
          if (ev.cancelable) ev.preventDefault()
        }
        return
      }
      if (s.x < 28 && dx > 65 && dx > Math.abs(dy) * 1.5) {
        const back = document.querySelector<HTMLElement>('header [data-a=back],header [data-a=listBack],header [data-a=detailBack]')
        if (back) {
          if (ev.cancelable) ev.preventDefault()
          back.click()
          return
        }
      }
      if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.5 || Date.now() - s.at > 1200) return

      const item = s.t.closest('.item')
      if (dx < 0 && item && ui.mode === 'list') {
        const b = item.querySelector<HTMLElement>('[data-a=jump]')
        const x = cur()
        if (b && x && confirm('Supprimer cet exercice ?')) {
          x.ex.splice(+(b.dataset.v ?? 0), 1)
          ui.ix = 0
          ui.pg = 0
          save()
          render()
        }
        return
      }

      const has = (sel: string) => document.querySelector(sel) !== null
      let dir = dx < 0 ? 1 : -1
      let action: string
      if (ui.mode === 'work' || ui.mode === 'edit' || ui.mode === 'past')
        action = s.t.closest('.sets') && has('[data-a="setPage"]') ? 'setPage'
          : s.t.closest('[data-fit="exList"]') && has('main [data-a="page"]') ? 'page'
          : 'move'
      else if (ui.mode === 'list' || ui.tab < 2) action = 'page'
      else if (ui.tab === 2 && ui.detail) action = s.t.closest('.group') && has('[data-a="detailSets"]') ? 'detailSets' : 'detailMove'
      else if (ui.tab === 2) action = s.t.closest('.cal') ? 'month' : 'page'
      else action = 'chart'
      // Chart pages go back in time: swiping right shows older data.
      if (action === 'chart') dir = -dir
      const btn = document.querySelector<HTMLButtonElement>(`main [data-a="${action}"][data-v="${dir}"]:not(:disabled)`)
      if (ev.cancelable) ev.preventDefault()
      btn?.click()
    },
    active,
  )
}
