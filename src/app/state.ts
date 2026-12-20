import { cap } from './layout.js'
import type { Draft, Mode } from './types.js'

/** UI state (not persisted). */
export const ui = {
  tab: 0,
  mode: '' as Mode,
  /** Plan or past session being edited. */
  draft: null as Draft | null,
  /** Current exercise index. */
  ix: 0,
  /** Current page of the main list. */
  pg: 0,
  /** Current page of the sets list. */
  sp: 0,
  month: new Date(),
  day: null as string | null,
  /** Id of the history session shown in detail. */
  detail: null as string | null,
  period: 30,
  metric: 'max' as 'max' | 'volume',
  exname: '',
  /** Exercise shown when the live session was last left. */
  liveIx: 0,
  /** Mode to return to when leaving the exercise list. */
  origin: '' as Mode,
  notice: '',
}

/** Shows exercise `i`, with the exercise list paged to it. */
export function showExercise(i: number): void {
  ui.ix = i
  ui.sp = 0
  ui.pg = Math.floor(i / cap('exList'))
}
