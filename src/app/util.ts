/** Returns the element matching `selector`; throws if it is missing. */
export function $<T extends HTMLElement = HTMLElement>(selector: string): T {
  const el = document.querySelector<T>(selector)
  if (!el) throw new Error(`Missing element ${selector}`)
  return el
}

export const elementOf = (t: EventTarget | null): Element | null => (t instanceof Element ? t : null)

export const uid = (): string => crypto.randomUUID()

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, c => ENTITIES[c])

export const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x))

/** Local date as YYYY-MM-DD. */
export function key(t: number | string | Date): string {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const fmt = (t: number | string | Date, o: Intl.DateTimeFormatOptions): string =>
  new Date(t).toLocaleDateString('fr-FR', o)

/** Seconds as m:ss. */
export const clock = (s: number): string => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`

/** Clamps page `p` to the pages of `n` items shown `k` at a time. */
export const clamp = (p: number, n: number, k: number): number => Math.max(0, Math.min(p, Math.ceil(n / k) - 1))

/** Name without accents or case, for matching exercises. */
export const normName = (n: string): string =>
  n.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
