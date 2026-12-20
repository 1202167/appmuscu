/**
 * Adaptive layout: lists are paged instead of scrolled, and the number of rows
 * per page is measured from the space actually available on screen.
 *
 * A paged list is rendered as `<div class="fit" data-fit="name">` (which takes
 * the free height) around one element holding `[data-row]` rows. After each
 * render, `measure()` computes how many rows fit; when that differs from the
 * value used, the caller renders again.
 */

const DEFAULT_CAPS: Record<string, number> = { sets: 4, plans: 5, exList: 6, history: 4, detailSets: 6 }
const caps = new Map<string, number>()

/** Rows per page for the list `name`. */
export const cap = (name: string): number => caps.get(name) ?? DEFAULT_CAPS[name] ?? 4

let chart = { w: 320, h: 205 }
export const chartSize = (): { w: number; h: number } => chart
/** Number of bars that fit in the chart. */
export const chartBars = (): number => Math.max(3, Math.min(24, Math.floor((chart.w - 55) / 44)))

/** Two-column layout: large screens, and phones in landscape. */
const splitQuery = matchMedia('(min-width: 1000px), (min-width: 640px) and (max-height: 500px)')
export const isSplit = (): boolean => splitQuery.matches

/** Updates capacities from the current DOM. Returns true when a new render is needed. */
export function measure(): boolean {
  let changed = false
  for (const box of document.querySelectorAll<HTMLElement>('[data-fit]')) {
    const name = box.dataset.fit!
    const rows = box.querySelectorAll<HTMLElement>('[data-row]')
    const inner = box.firstElementChild
    if (!rows.length || !inner) continue
    const first = rows[0].getBoundingClientRect()
    const last = rows[rows.length - 1].getBoundingClientRect()
    const gap = parseFloat(getComputedStyle(rows[0].parentElement!).rowGap) || 0
    const chrome = inner.getBoundingClientRect().height - (last.bottom - first.top)
    const avail = box.clientHeight - chrome
    const n = avail < first.height ? 1 : Math.floor((avail - first.height) / (first.height + gap)) + 1
    if (caps.get(name) !== n) {
      caps.set(name, n)
      changed = true
    }
  }
  const box = document.querySelector<HTMLElement>('[data-chart]')
  if (box) {
    const w = box.clientWidth, h = box.clientHeight
    if (w > 0 && (Math.abs(w - chart.w) > 1 || Math.abs(h - chart.h) > 1)) {
      chart = { w, h }
      changed = true
    }
  }
  return changed
}
