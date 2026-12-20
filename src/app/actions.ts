import { ask, chooseExercise, exerciseMenu, openSettings } from './dialogs.js'
import { openImport } from './import.js'
import { cap } from './layout.js'
import { render } from './render.js'
import { showExercise, ui } from './state.js'
import { cur, D, newPlan, save } from './store.js'
import type { ActiveSession, Plan, Session } from './types.js'
import { $, clamp, clone, elementOf, key, normName, uid } from './util.js'

/** Starts a live session from `p` (or resumes the current one), with weights from the last time. */
function start(p: Plan): void {
  if (!D.active) {
    const a: ActiveSession = { ...clone(p), id: uid(), started: Date.now(), deadline: 0 }
    const past = D.history.slice().sort((x, y) => y.date - x.date).flatMap(z => z.ex)
    a.ex.forEach(e => {
      const old = past.find(z => normName(z.name) === normName(e.name))
      e.sets.forEach((s, i) => {
        s.done = false
        if (s.kg == null && old) s.kg = old.sets[Math.min(i, old.sets.length - 1)]?.kg ?? null
      })
    })
    D.active = a
  }
  ui.mode = 'work'
  ui.tab = 0
  ui.ix = ui.sp = ui.pg = 0
}

/** Starts a rest of `ms` milliseconds (0 stops the timer). */
function startRest(a: ActiveSession, ms: number): void {
  a.deadline = ms ? Date.now() + ms : 0
  a.restMs = ms
}

function finish(): void {
  const active = D.active
  if (!active) return
  const z = clone(active)
  z.ex = z.ex.map(e => ({ ...e, sets: e.sets.filter(s => s.done) })).filter(e => e.sets.length)
  if (!z.ex.length) {
    if (confirm('Aucune série validée. Abandonner ?')) {
      D.active = null
      ui.mode = ''
    }
    save()
    render()
    return
  }
  ask(
    'Enregistrer la séance',
    [
      { label: 'Date', name: 'date', type: 'date', value: key(Date.now()) },
      { label: 'Durée (minutes)', name: 'minutes', type: 'number', value: String(Math.max(1, Math.round((Date.now() - z.started) / 60000))) },
    ],
    v => {
      if (!v.date || v.date > key(Date.now()) || !Number.isFinite(+v.minutes) || +v.minutes < 0) {
        ui.notice = 'Date ou durée invalide.'
        return
      }
      const s: Session = { ...z, date: new Date(v.date + 'T12:00:00').getTime(), duration: +v.minutes * 60 }
      D.history.push(s)
      D.active = null
      showSaved(s)
    },
  )
}

/** Opens the history on the day of `s`. */
function showSaved(s: Session): void {
  ui.mode = ''
  ui.tab = 2
  ui.detail = null
  ui.month = new Date(s.date)
  ui.day = key(s.date)
  ui.pg = 0
}

function savePast(): void {
  const d = ui.draft
  if (!d) return
  const { pastDate, minutes, ...rest } = clone(d)
  if (!d.name.trim() || !pastDate || pastDate > key(Date.now()) || !d.ex.some(e => e.sets.length) || minutes == null || !Number.isFinite(minutes) || minutes < 0) {
    ui.notice = 'Vérifiez la date, la durée et les séries.'
    return
  }
  const s: Session = {
    ...rest,
    date: new Date(pastDate + 'T12:00:00').getTime(),
    duration: minutes * 60,
    ex: rest.ex.filter(e => e.sets.length),
  }
  s.ex.forEach(e => e.sets.forEach(z => (z.done = true)))
  D.history = D.history.filter(h => h.id !== s.id).concat(s)
  showSaved(s)
}

function onClick(ev: MouseEvent): void {
  const t = elementOf(ev.target)?.closest<HTMLButtonElement>('[data-a]')
  if (!t || t.disabled) return
  const a = t.dataset.a, v = t.dataset.v ?? '', i = +v
  const x = cur(), e = x?.ex[ui.ix]
  ui.notice = ''
  // Remember where the live session was, for "Retourner à la séance".
  if (ui.mode === 'work') ui.liveIx = ui.ix
  switch (a) {
    // Navigation
    case 'tab':
      ui.tab = i
      ui.mode = ''
      ui.detail = null
      ui.pg = 0
      break
    case 'back':
      ui.mode = ''
      ui.pg = 0
      break
    case 'page':
    case 'chart':
      ui.pg = Math.max(0, ui.pg + i)
      break

    // Plans
    case 'new':
      ui.draft = newPlan('Nouveau programme')
      ui.mode = 'edit'
      ui.tab = 1
      ui.ix = ui.sp = ui.pg = 0
      break
    case 'edit': {
      const p = D.plans.find(p => p.id === v)
      if (!p) break
      ui.draft = clone(p)
      ui.mode = 'edit'
      ui.ix = ui.sp = ui.pg = 0
      break
    }
    case 'savePlan': {
      const d = ui.draft
      if (!d) break
      if (!d.name.trim() || !d.ex.length) {
        ui.notice = 'Ajoutez un nom et un exercice.'
        break
      }
      D.plans = D.plans.filter(p => p.id !== d.id).concat(clone(d))
      ui.mode = ''
      ui.pg = 0
      break
    }
    case 'duplicate':
      if (ui.draft) {
        ui.draft.id = uid()
        ui.draft.name += ' — Copie'
      }
      break
    case 'deletePlan':
      if (ui.draft && confirm('Supprimer ce programme ?')) {
        const id = ui.draft.id
        D.plans = D.plans.filter(p => p.id !== id)
        ui.mode = ''
        ui.pg = 0
      }
      break
    case 'import':
      openImport()
      return
    case 'settings':
      openSettings()
      return

    // Live session
    case 'start': {
      const p = D.plans.find(p => p.id === v)
      if (p) start(p)
      break
    }
    case 'free':
      start(newPlan('Séance libre'))
      break
    case 'resume':
      if (D.active) {
        start(D.active)
        showExercise(Math.max(0, Math.min(ui.liveIx, D.active.ex.length - 1)))
      }
      break
    case 'check': {
      const s = e?.sets[i]
      if (!e || !s || !D.active) break
      if (s.kg == null) {
        ui.notice = 'Renseignez la charge (0 si poids du corps).'
        break
      }
      s.done = !s.done
      // No timer for a rest of 0 (exercises chained as a superset).
      if (s.done) startRest(D.active, e.rest > 0 ? e.rest * 1000 : 0)
      break
    }
    case 'extend':
      if (D.active) startRest(D.active, Math.max(0, D.active.deadline - Date.now()) + 30000)
      break
    case 'skip':
      if (D.active) D.active.deadline = 0
      break
    case 'finish':
      finish()
      return

    // Exercises and sets of the current workout
    case 'addEx':
      if (x) chooseExercise(x)
      return
    case 'exMenu':
      if (x && e) exerciseMenu(x, e)
      return
    case 'addSet':
      if (e) {
        e.sets.push({ ...(e.sets[e.sets.length - 1] ?? { kg: 0, reps: 10 }), done: false })
        ui.sp = Math.floor((e.sets.length - 1) / cap('sets'))
      }
      break
    case 'delSet':
      if (e) {
        e.sets.splice(i, 1)
        ui.sp = clamp(ui.sp, e.sets.length, cap('sets'))
      }
      break
    case 'setPage':
      if (e) ui.sp = clamp(ui.sp + i, e.sets.length, cap('sets'))
      break
    case 'move':
      showExercise(ui.ix + i)
      break
    case 'pick':
      showExercise(i)
      break
    case 'list':
      ui.origin = ui.mode
      ui.mode = 'list'
      ui.pg = 0
      break
    case 'listBack':
      ui.mode = ui.origin
      break
    case 'jump':
      showExercise(i)
      ui.mode = ui.origin
      break
    case 'up':
    case 'down': {
      const j = i + (a === 'up' ? -1 : 1)
      if (!x || j < 0 || j >= x.ex.length) break
      ;[x.ex[i], x.ex[j]] = [x.ex[j], x.ex[i]]
      // Keep the current exercise selected when it moves.
      if (ui.ix === i) ui.ix = j
      else if (ui.ix === j) ui.ix = i
      break
    }

    // History
    case 'past': {
      const today = key(Date.now())
      ui.draft = { ...newPlan('Séance libre'), pastDate: ui.day && ui.day <= today ? ui.day : today, minutes: 60 }
      ui.mode = 'past'
      ui.ix = ui.sp = ui.pg = 0
      break
    }
    case 'editPast': {
      const z = D.history.find(s => s.id === ui.detail)
      if (!z) break
      ui.draft = { ...clone(z), pastDate: key(z.date), minutes: Math.round(z.duration / 60) }
      ui.mode = 'past'
      ui.ix = ui.sp = ui.pg = 0
      break
    }
    case 'savePast':
      savePast()
      break
    case 'month':
      ui.month = new Date(ui.month.getFullYear(), ui.month.getMonth() + i, 1)
      ui.day = null
      ui.pg = 0
      break
    case 'today':
      ui.month = new Date()
      ui.day = key(ui.month)
      ui.pg = 0
      break
    case 'day':
      ui.day = ui.day === v ? null : v
      ui.month = new Date(v + 'T12:00')
      ui.pg = 0
      break
    case 'clear':
      ui.day = null
      ui.pg = 0
      break
    case 'detail':
      ui.detail = v
      ui.ix = ui.sp = 0
      break
    case 'detailBack':
      ui.detail = null
      break
    case 'detailMove':
      ui.ix += i
      ui.sp = 0
      break
    case 'detailSets':
      ui.sp += i
      break
    case 'deleteHistory':
      if (confirm('Supprimer cette séance ?')) {
        const id = ui.detail
        D.history = D.history.filter(s => s.id !== id)
        ui.detail = null
      }
      break

    // Stats
    case 'period':
      ui.period = i
      ui.pg = 0
      break
    case 'metric':
      ui.metric = v === 'volume' ? 'volume' : 'max'
      ui.pg = 0
      break
  }
  save()
  render()
}

function onInput(ev: Event): void {
  const t = ev.target as HTMLInputElement | HTMLSelectElement
  const f = t.dataset.f, x = cur(), e = x?.ex[ui.ix]
  if (f === 'stat') {
    ui.exname = t.value
    ui.pg = 0
    render()
  }
  if (f === 'pastPlan') {
    const p = D.plans.find(p => p.id === t.value)
    if (p && x) {
      x.name = p.name
      x.ex = clone(p.ex)
      ui.ix = ui.sp = ui.pg = 0
      render()
    }
    return
  }
  if (x) {
    if (f === 'plan') x.name = t.value
    if (f === 'pastDate') x.pastDate = t.value
    if (f === 'minutes') x.minutes = Math.max(0, +t.value || 0)
  }
  const s = e?.sets[+(t.dataset.j ?? -1)]
  if (s && f === 'kg') s.kg = t.value === '' ? null : Math.max(0, +t.value || 0)
  if (s && f === 'reps') s.reps = Math.max(0, +t.value || 0)
  save()
}

export function installActions(): void {
  const app = $('#app')
  app.addEventListener('click', onClick)
  app.addEventListener('input', onInput)
}
