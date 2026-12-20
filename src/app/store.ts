import { ui } from './state.js'
import type { Data, Draft, Exercise, Plan } from './types.js'
import { uid } from './util.js'

const STORAGE_KEY = 'training'

function load(): Data {
  try {
    const d = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (d) return d as Data
  } catch {
    // Unreadable data: start empty.
  }
  return { plans: [], history: [], active: null }
}

export let D: Data = load()

export function replaceData(d: Data): void {
  D = d
}

export function save(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(D))
  } catch {
    ui.notice = 'Stockage indisponible : exportez vos données.'
  }
}

/** The workout being shown or edited. */
export function cur(): Draft | null {
  const editing = (m: string) => m === 'edit' || m === 'past'
  return editing(ui.mode) || (ui.mode === 'list' && editing(ui.origin)) ? ui.draft : D.active
}

export const newExercise = (name: string): Exercise => ({ name, rest: 120, sets: [{ kg: null, reps: 10, done: false }] })
export const newPlan = (name: string): Plan => ({ id: uid(), name, ex: [] })

/** Checks the shape of an imported backup. May throw on malformed input. */
export function isBackup(z: unknown): z is Data {
  if (!z || typeof z !== 'object') return false
  const d = z as Partial<Data>
  if (!Array.isArray(d.plans) || !Array.isArray(d.history)) return false
  return [...d.plans, ...d.history, ...(d.active ? [d.active] : [])].every(
    p =>
      typeof p.name === 'string' &&
      Array.isArray(p.ex) &&
      p.ex.every(
        e =>
          typeof e.name === 'string' &&
          Array.isArray(e.sets) &&
          e.sets.every(s => (s.kg === null || Number.isFinite(s.kg)) && Number.isFinite(s.reps)),
      ),
  )
}
