import { B, FILL, fit, group, pager } from './html.js'
import { cap, chartBars, chartSize, isSplit, measure } from './layout.js'
import { ui } from './state.js'
import { cur, D } from './store.js'
import type { ActiveSession, Draft, Exercise, Session, WorkSet } from './types.js'
import { $, clamp, clock, esc, fmt, key } from './util.js'

const TABS = ['Séances', 'Programmes', 'Historique', 'Stats']
const ICONS = [
  '<path d="M3 9v6m4-9v12m10-12v12m4-9v6M7 12h10"/>',
  '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8"/>',
  '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  '<path d="M4 20V4M4 20h17M8 17v-5M13 17V8M18 17V5"/>',
]
const PERIODS: [number, string][] = [[30, '1 M'], [90, '3 M'], [180, '6 M'], [365, '1 A']]

interface View {
  title: string
  left?: string
  right?: string
  /** One column, or two columns on wide screens. */
  body: string | [string, string]
}

export function render(): void {
  // Paged lists size themselves from the rendered layout: draw, measure, redraw until stable.
  for (let pass = 0; pass < 4; pass++) {
    draw()
    if (!measure()) break
  }
  tick()
}

/** Rest timer of the live session: state, time left and progress bar width. */
function restState(a: ActiveSession): { state: 'idle' | 'running' | 'over'; time: string; width: string } {
  const left = a.deadline - Date.now()
  const state = !a.deadline ? 'idle' : left > 0 ? 'running' : 'over'
  const width = state === 'running' ? `${Math.min(100, (left / (a.restMs || left)) * 100)}%` : state === 'over' ? '100%' : '0%'
  return { state, time: clock(Math.ceil(Math.max(0, left) / 1000)), width }
}

/** Updates the session clocks: elapsed time and the rest timer, in the workout and in the session bar. */
export function tick(): void {
  const a = D.active
  if (!a) return
  const now = Date.now()
  const elapsed = document.getElementById('elapsed')
  if (elapsed) elapsed.textContent = clock(Math.floor((now - a.started) / 1000))
  const { state, time, width } = restState(a)
  const panel = document.getElementById('rest')
  if (panel) {
    panel.className = `panel rest ${state}`
    $('#timer').textContent = time
    $('#restLabel').textContent = state === 'over' ? 'Repos terminé · série suivante' : 'Repos'
    $('#restBar').style.width = width
  }
  const bar = document.getElementById('sessionBar')
  if (bar) {
    bar.className = `session-bar ${state}`
    $('#sbTimer').textContent = time
    $('#sbLabel').textContent = state === 'over' ? 'Repos terminé' : 'Repos'
    $('#sbProgress').style.width = width
  }
}

function restPanel(a: ActiveSession): string {
  const r = restState(a)
  return `<div class="panel rest ${r.state}" id="rest"><div class="row"><div class="rest-text"><small id="restLabel">${r.state === 'over' ? 'Repos terminé · série suivante' : 'Repos'}</small><div class="timer" id="timer">${r.time}</div></div>${B('extend', '+30 s', '', '')}${B('skip', 'Passer', '', '')}</div><div class="bar"><i id="restBar" style="width:${r.width}"></i></div></div>`
}

/** Whether the live workout is on screen (else the session bar shows it). */
const inWorkout = () => ui.mode === 'work' || (ui.mode === 'list' && ui.origin === 'work')

/** Shortcut back to the live session, with its rest timer, on every other screen. */
function sessionBar(): string {
  const a = D.active
  if (!a || inWorkout()) return ''
  // Drawn in its current state so the bar does not animate from zero on every render; tick() keeps it live.
  const r = restState(a)
  return `<button class="session-bar ${r.state}" id="sessionBar" data-a="resume"><span class="sb-main"><small>Retourner à la séance</small><span class="sb-name">${esc(a.name)} · <span id="elapsed"></span></span></span><span class="sb-rest"><small id="sbLabel">${r.state === 'over' ? 'Repos terminé' : 'Repos'}</small><span class="sb-timer" id="sbTimer">${r.time}</span></span><span class="chev">›</span><i class="sb-track"><i id="sbProgress" style="width:${r.width}"></i></i></button>`
}

function draw(): void {
  const v = view(isSplit())
  const notice = ui.notice ? `<small>${esc(ui.notice)}</small>` : ''
  const main = Array.isArray(v.body)
    ? `<main class="split"><section class="col">${v.body[0]}</section><section class="col">${v.body[1]}${notice}</section></main>`
    : `<main>${v.body}${notice}</main>`
  const nav = TABS.map((n, i) => B('tab', `<svg viewBox="0 0 24 24">${ICONS[i]}</svg>${n}`, i, ui.tab === i ? 'active' : '')).join('')
  $('#app').innerHTML = `<header><div>${v.left ?? ''}</div><strong>${v.title}</strong><div>${v.right ?? ''}</div></header>${main}${sessionBar()}<nav>${nav}</nav>`
}

function view(split: boolean): View {
  if (ui.mode) {
    const x = cur()
    if (x) return ui.mode === 'list' ? exerciseListView(x) : workoutView(x, split)
    ui.mode = ''
  }
  if (ui.tab === 0) return sessionsView(split)
  if (ui.tab === 1) return programsView(split)
  if (ui.tab === 2) {
    const s = ui.detail ? D.history.find(s => s.id === ui.detail) : undefined
    if (s) return detailView(s, split)
    ui.detail = null
    return historyView(split)
  }
  return statsView(split)
}

/** Live session, plan editor and past-session editor. */
function workoutView(x: Draft, split: boolean): View {
  const live = ui.mode === 'work', past = ui.mode === 'past'
  const e = x.ex[ui.ix]
  let meta = ''
  if (!live) meta += `<input data-f="plan" value="${esc(x.name)}">`
  if (past && !x.ex.length && D.plans.length)
    meta += `<select data-f="pastPlan"><option value="">Choisir un programme</option>${D.plans.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select>`
  if (past)
    meta += `<div class="row"><input type="date" data-f="pastDate" value="${esc(x.pastDate)}" max="${key(Date.now())}"><input type="number" min="0" data-f="minutes" value="${esc(x.minutes)}" aria-label="Durée en minutes"><small>min</small></div>`
  if (live) {
    const all = x.ex.flatMap(z => z.sets)
    meta += `<small>${all.filter(s => s.done).length}/${all.length} séries · <span id="elapsed"></span></small>`
  }
  const exercise = e ? exerciseBlock(x, e, live, split) : ''
  const addEx = B('addEx', '+ Ajouter un exercice', '', live ? '' : 'primary')
  const footer = live
    ? restPanel(D.active!)
    : ui.mode === 'edit'
      ? `<div class="row">${B('duplicate', 'Dupliquer')}${B('deletePlan', 'Supprimer', '', 'red')}</div>`
      : ''
  const head = {
    title: esc(x.name),
    left: B('back', '‹ Retour'),
    right: B(live ? 'finish' : past ? 'savePast' : 'savePlan', live ? 'Terminer' : 'OK'),
  }
  if (!split) return { ...head, body: meta + (e ? exercise : empty('Aucun exercice', 'Ajoutez un premier exercice.')) + addEx + (e ? '' : FILL) + footer }
  const list = x.ex.length ? exerciseSidebar(x, live) : FILL
  return { ...head, body: [meta + list + addEx + footer, exercise || empty('Aucun exercice', 'Ajoutez un premier exercice à ce programme.')] }
}

function exerciseBlock(x: Draft, e: Exercise, live: boolean, split: boolean): string {
  const size = cap('sets')
  ui.sp = clamp(ui.sp, e.sets.length, size)
  const range = (s: WorkSet) => (s.repMin != null ? `${s.repMin}–${s.repMax}` : '')
  // Target reps go in the column header when every set shares them, else under each input.
  const ranges = new Set(e.sets.map(range))
  const common = ranges.size === 1 ? [...ranges][0] : ''
  let h = `<div class="row">${B('move', '‹', -1, 'blue', ui.ix === 0)}<small>Exercice ${ui.ix + 1}/${x.ex.length}</small>${split ? '' : B('list', 'Tous')}${B('move', '›', 1, 'blue', ui.ix === x.ex.length - 1)}</div>`
  const done = e.sets.filter(s => s.done).length
  h += `<div class="ex-head"><div><strong>${esc(e.name)}</strong><small>${live ? `${done}/${e.sets.length} séries` : `${e.sets.length} série${e.sets.length > 1 ? 's' : ''}`} · repos ${clock(e.rest)}</small></div>${B('exMenu', '•••', '', 'blue icon')}</div>`
  if (live) {
    const prev = D.history.slice().reverse().flatMap(s => s.ex).find(z => z.name === e.name)
    h += `<small class="truncate">Dernière fois : ${prev ? prev.sets.map(s => `${s.kg ?? '—'} kg × ${s.reps}`).join(' · ') : 'jamais'}</small>`
  }
  const rows = e.sets
    .slice(ui.sp * size, ui.sp * size + size)
    .map((s, k) => {
      const j = ui.sp * size + k
      const hint = !common && range(s) ? `<small class="hint">${range(s)}</small>` : ''
      const check = live ? B('check', '✓', j, s.done ? 'green' : '') : '<span></span>'
      return `<div class="sets${live && s.done ? ' done' : ''}" data-row><small>${j + 1}</small><input type="number" min="0" step="0.5" inputmode="decimal" data-f="kg" data-j="${j}" placeholder="kg" value="${s.kg ?? ''}"><span class="reps"><input type="number" min="1" inputmode="numeric" data-f="reps" data-j="${j}" value="${s.reps}">${hint}</span>${check}${B('delSet', '×', j, 'red')}</div>`
    })
    .join('')
  h += `<div class="sets head"><small>#</small><small>kg</small><small>Reps${common ? ` · ${common}` : ''}</small><span></span><span></span></div>`
  h += fit('sets', `<div class="rows">${rows}</div>`) + pager(ui.sp, e.sets.length, size, 'setPage')
  h += B('addSet', '+ Ajouter une série', '', '')
  return h
}

/** Exercise list shown next to the current exercise on wide screens. */
function exerciseSidebar(x: Draft, live: boolean): string {
  const k = cap('exList')
  ui.pg = clamp(ui.pg, x.ex.length, k)
  const rows = x.ex
    .slice(ui.pg * k, ui.pg * k + k)
    .map((z, o) => {
      const j = ui.pg * k + o
      const info = live ? `${z.sets.filter(s => s.done).length}/${z.sets.length}` : `${z.sets.length} série${z.sets.length > 1 ? 's' : ''}`
      return `<div class="item${j === ui.ix ? ' current' : ''}" data-row>${B('pick', esc(z.name), j, 'blue truncate')}<small>${info}</small>${B('up', '↑', j)}${B('down', '↓', j)}</div>`
    })
    .join('')
  return fit('exList', group(rows)) + pager(ui.pg, x.ex.length, k)
}

function exerciseListView(x: Draft): View {
  const k = cap('exList')
  ui.pg = clamp(ui.pg, x.ex.length, k)
  const rows = x.ex
    .slice(ui.pg * k, ui.pg * k + k)
    .map((e, o) => {
      const j = ui.pg * k + o
      return `<div class="item" data-row>${B('jump', esc(e.name), j, 'blue truncate')}${B('up', '↑', j)}${B('down', '↓', j)}</div>`
    })
    .join('')
  return {
    title: 'Exercices',
    left: B('listBack', '‹ Retour'),
    right: B('addEx', '＋'),
    body: fit('exList', group(rows)) + pager(ui.pg, x.ex.length, k),
  }
}

const GEAR =
  '<svg class="icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>'

/** Tappable list row: title, detail line and a chevron. */
const card = (action: string, v: string, title: string, meta: string, cls = '') =>
  `<button class="card${cls ? ' ' + cls : ''}" data-a="${action}" data-v="${esc(v)}" data-row><span class="card-main"><span class="card-title">${title}</span><small>${meta}</small></span><span class="chev">›</span></button>`

const empty = (title: string, text: string, action = '') =>
  `<div class="empty"><strong>${title}</strong><small>${text}</small>${action}</div>`

/** "today", "yesterday", "3 days ago" or a date. */
function ago(t: number): string {
  const day = (d: number) => new Date(d).setHours(0, 0, 0, 0)
  const n = Math.round((day(Date.now()) - day(t)) / 864e5)
  return n <= 0 ? 'aujourd’hui' : n === 1 ? 'hier' : n < 7 ? `il y a ${n} jours` : `le ${fmt(t, { day: 'numeric', month: 'short' })}`
}

/** Paged programme cards for tab 0 (start) or tab 1 (edit). */
function planCards(start: boolean, emptyState: string): string {
  const k = cap('plans')
  ui.pg = clamp(ui.pg, D.plans.length, k)
  if (!D.plans.length) return emptyState + FILL
  const cards = D.plans
    .slice(ui.pg * k, ui.pg * k + k)
    .map(p => {
      const sets = p.ex.reduce((n, e) => n + e.sets.length, 0)
      const last = D.history.filter(s => s.name === p.name).reduce((m, s) => Math.max(m, s.date), 0)
      const meta = start ? `${p.ex.length} exercices · ${last ? 'fait ' + ago(last) : 'jamais fait'}` : `${p.ex.length} exercices · ${sets} séries`
      return card(start ? 'start' : 'edit', p.id, esc(p.name), meta)
    })
    .join('')
  return fit('plans', `<div class="cards">${cards}</div>`) + pager(ui.pg, D.plans.length, k)
}

/** Tab 0: start or resume a workout. */
function sessionsView(split: boolean): View {
  const list = planCards(
    true,
    empty('Aucun programme', 'Créez ou importez un programme pour lancer vos séances en un geste.', B('tab', 'Aller aux programmes', 1, 'primary')),
  )
  const free = B('free', 'Séance libre', '', D.plans.length ? '' : 'primary')
  const head = { title: TABS[0], right: `<button data-a="settings" class="blue icon" aria-label="Réglages">${GEAR}</button>` }
  return { ...head, body: split ? [list, free] : list + free }
}

/** Tab 1: create, edit and import programmes. */
function programsView(split: boolean): View {
  const list = planCards(false, empty('Aucun programme', 'Créez un programme ou importez un fichier JSON ou PDF.'))
  const actions = B('new', '+ Nouveau programme', '', 'primary') + B('import', 'Importer (JSON ou PDF)', '', '')
  return { title: TABS[1], body: split ? [list, actions] : list + actions }
}

function historyView(split: boolean): View {
  const m = new Date(ui.month.getFullYear(), ui.month.getMonth(), 1)
  const start = (m.getDay() + 6) % 7
  const rows = D.history
    .slice()
    .sort((a, b) => b.date - a.date)
    .filter(s => (ui.day ? key(s.date) === ui.day : key(s.date).slice(0, 7) === key(m).slice(0, 7)))
  const k = cap('history')
  ui.pg = clamp(ui.pg, rows.length, k)
  const trained = new Set(D.history.map(s => key(s.date)))
  const days = Array.from({ length: 42 }, (_, i) => {
    const t = new Date(m.getFullYear(), m.getMonth(), i - start + 1), d = key(t)
    return `<button class="day ${ui.day === d ? 'sel' : ''} ${t.getMonth() !== m.getMonth() ? 'outside' : ''}" data-a="day" data-v="${d}"><span>${t.getDate()}</span>${trained.has(d) ? '<i></i>' : ''}</button>`
  }).join('')
  const cal =
    `<div class="row"><strong>${fmt(m, { month: 'long', year: 'numeric' })}</strong><div>${B('month', '‹', -1)}${B('month', '›', 1)}</div></div>` +
    `<div class="cal">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(s => `<small>${s}</small>`).join('')}${days}</div>`
  const items = rows
    .slice(ui.pg * k, ui.pg * k + k)
    .map(s => card('detail', s.id, esc(s.name), `${fmt(s.date, { weekday: 'short', day: 'numeric', month: 'short' })} · ${Math.round(s.duration / 60)} min · ${s.ex.reduce((n, e) => n + e.sets.length, 0)} séries`))
    .join('')
  const list =
    `<div class="row"><strong>${ui.day ? fmt(ui.day + 'T12:00', { day: 'numeric', month: 'long' }) : 'Séances du mois'}</strong>${ui.day ? B('clear', 'Tout afficher') : `<small>${rows.length}</small>`}</div>` +
    (items ? fit('history', `<div class="cards">${items}</div>`) : empty(ui.day ? 'Rien ce jour-là' : 'Aucune séance ce mois-ci', 'Touchez ＋ pour ajouter une séance passée.') + FILL) +
    pager(ui.pg, rows.length, k)
  return { title: TABS[2], right: B('today', 'Aujourd’hui') + B('past', '＋'), body: split ? [cal, list] : cal + list }
}

function detailView(s: Session, split: boolean): View {
  const head = { title: esc(s.name), left: B('detailBack', '‹ Retour'), right: B('editPast', 'Modifier') }
  const del = B('deleteHistory', 'Supprimer la séance', '', 'red')
  ui.ix = Math.max(0, Math.min(ui.ix, s.ex.length - 1))
  const e = s.ex[ui.ix]
  if (!e) return { ...head, body: '<small>Aucun exercice</small>' + FILL + del }
  const k = cap('detailSets')
  ui.sp = clamp(ui.sp, e.sets.length, k)
  const info =
    `<small>${fmt(s.date, { dateStyle: 'long' })} · ${Math.round(s.duration / 60)} min</small>` +
    `<div class="row">${B('detailMove', '‹', -1, 'blue', ui.ix === 0)}<small>${ui.ix + 1}/${s.ex.length}</small>${B('detailMove', '›', 1, 'blue', ui.ix === s.ex.length - 1)}</div>` +
    `<strong>${esc(e.name)}</strong>`
  const items = e.sets
    .slice(ui.sp * k, ui.sp * k + k)
    .map((z, o) => `<div class="item" data-row><small>${ui.sp * k + o + 1}</small>${z.kg ?? '—'} kg<span>${z.reps} reps</span></div>`)
    .join('')
  const sets = fit('detailSets', group(items)) + pager(ui.sp, e.sets.length, k, 'detailSets')
  return { ...head, body: split ? [info + FILL + del, sets] : info + sets + del }
}

interface Point {
  date: number
  v: number
}

function statsView(split: boolean): View {
  const head = { title: TABS[3] }
  const names = [...new Set(D.history.flatMap(s => s.ex.map(e => e.name)))]
  if (!names.includes(ui.exname)) ui.exname = names[0] ?? ''
  if (!names.length) return { ...head, body: empty('Pas encore de statistiques', 'Terminez une séance pour suivre vos progrès ici.') }
  const pts: Point[] = D.history
    .filter(s => s.date >= Date.now() - ui.period * 864e5)
    .sort((a, b) => a.date - b.date)
    .flatMap(s => {
      const sets = s.ex.filter(e => e.name === ui.exname).flatMap(e => e.sets)
      if (!sets.length) return []
      const v = ui.metric === 'max' ? Math.max(...sets.map(z => z.kg ?? 0)) : sets.reduce((n, z) => n + (z.kg ?? 0) * z.reps, 0)
      return [{ date: s.date, v }]
    })
  const controls =
    `<select data-f="stat">${names.map(n => `<option ${n === ui.exname ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>` +
    `<div class="seg">${PERIODS.map(([v, n]) => B('period', n, v, ui.period === v ? 'active' : '')).join('')}</div>` +
    `<div class="seg">${B('metric', 'Charge maximale', 'max', ui.metric === 'max' ? 'active' : '')}${B('metric', 'Volume', 'volume', ui.metric === 'volume' ? 'active' : '')}</div>`
  if (!pts.length) return { ...head, body: controls + empty('Aucune donnée', 'Pas de séance avec cet exercice sur cette période.') }

  // Page 0 shows the most recent bars; "‹" goes back in time.
  const bars = chartBars()
  ui.pg = clamp(ui.pg, pts.length, bars)
  const end = pts.length - ui.pg * bars
  const pages = Math.ceil(pts.length / bars)
  const nav = pts.length > bars ? `<div class="row">${B('chart', '‹', 1, 'blue', ui.pg >= pages - 1)}<small>${pages - ui.pg}/${pages}</small>${B('chart', '›', -1, 'blue', ui.pg === 0)}</div>` : ''
  const panel = `<div class="panel chart-panel"><small>Dernière séance</small><h2>${pts[pts.length - 1].v} kg</h2><div class="chart-box" data-chart>${chartSvg(pts.slice(Math.max(0, end - bars), end))}</div>${nav}</div>`
  const summary = group(`<div class="item">Record <strong>${Math.max(...pts.map(p => p.v))} kg</strong></div><div class="item">Séances <strong>${pts.length}</strong></div>`)
  return { ...head, body: split ? [controls + summary, panel] : controls + panel + summary }
}

/** Bar chart drawn at the measured size of its box, so text keeps the same size on every screen. */
function chartSvg(ps: Point[]): string {
  const { w, h } = chartSize()
  const W = Math.max(200, w), H = Math.max(120, h)
  const top = Math.ceil(Math.max(1, ...ps.map(p => p.v)) / 4) * 4
  const base = H - 30, plot = base - 35, slot = (W - 55) / ps.length, bw = Math.min(26, slot * 0.7)
  const grid = Array.from({ length: 5 }, (_, i) => {
    const y = base - (i * plot) / 4
    return `<line x1="45" x2="${W - 10}" y1="${y}" y2="${y}" stroke="#444"/><text x="40" y="${y + 4}" fill="#aaa" text-anchor="end" font-size="10">${(top * i) / 4}</text>`
  }).join('')
  const bars = ps
    .map((p, i) => {
      const x = 45 + slot * (i + 0.5), bh = (p.v / top) * plot
      return `<rect x="${x - bw / 2}" y="${base - bh}" width="${bw}" height="${bh}" rx="3" fill="#0a84ff"/><text x="${x}" y="${base - bh - 6}" fill="white" text-anchor="middle" font-size="10">${Math.round(p.v * 10) / 10}</text><text x="${x}" y="${base + 17}" fill="#aaa" text-anchor="middle" font-size="10">${fmt(p.date, { day: '2-digit', month: '2-digit' })}</text>`
    })
    .join('')
  return `<svg class="chart" viewBox="0 0 ${W} ${H}">${grid}${bars}</svg>`
}
