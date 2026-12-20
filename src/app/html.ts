import { esc } from './util.js'

/** Button handled by the click dispatcher in actions.ts (`data-a` = action, `data-v` = value). */
export const B = (a: string, text: string, v: string | number = '', cls = 'blue', disabled = false): string =>
  `<button data-a="${a}" data-v="${esc(v)}" class="${cls}"${disabled ? ' disabled' : ''}>${text}</button>`

/** ‹ page/total › controls, shown only when `n` items need more than one page of `k`. */
export function pager(p: number, n: number, k: number, action = 'page'): string {
  const pages = Math.ceil(n / k)
  if (n <= k) return ''
  return `<div class="row">${B(action, '‹', -1, 'blue', p === 0)}<small>${p + 1}/${pages}</small>${B(action, '›', 1, 'blue', p >= pages - 1)}</div>`
}

export const group = (h: string): string => `<div class="group">${h}</div>`

/** Paged list that fills the free height; see layout.ts. */
export const fit = (name: string, inner: string): string => `<div class="fit" data-fit="${name}">${inner}</div>`

export const FILL = '<div class="fill"></div>'
