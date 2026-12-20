export interface WorkSet {
  kg: number | null
  reps: number
  done: boolean
  /** Target rep range, set by the PDF import. */
  repMin?: number
  repMax?: number
}

export interface Exercise {
  name: string
  /** Rest between sets, in seconds. */
  rest: number
  sets: WorkSet[]
}

export interface Plan {
  id: string
  name: string
  ex: Exercise[]
}

export interface ActiveSession extends Plan {
  started: number
  /** Timestamp at which the current rest timer ends (0 = no timer). */
  deadline: number
  /** Full length of the current rest, in ms, for the progress bar. */
  restMs?: number
}

export interface Session extends Plan {
  date: number
  /** Duration in seconds. */
  duration: number
  started?: number
  deadline?: number
}

/** Whatever is being edited: a plan, the live session, or a past session being entered. */
export interface Draft extends Plan {
  pastDate?: string
  minutes?: number
  date?: number
  duration?: number
  started?: number
  deadline?: number
}

export interface Data {
  plans: Plan[]
  history: Session[]
  active: ActiveSession | null
}

export type Mode = '' | 'work' | 'edit' | 'past' | 'list'
