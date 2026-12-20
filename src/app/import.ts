import { openModal } from './dialogs.js'
import { previewPdfPlans, readPdfPlans } from './pdf.js'
import { render } from './render.js'
import { ui } from './state.js'
import { D, save } from './store.js'
import type { Exercise, Plan, WorkSet } from './types.js'
import { $, esc, normName, uid } from './util.js'

/** Asks for a programme file (JSON or PDF), then lets the user pick which programmes to import. */
export function openImport(): void {
  openModal(
    '<strong>Importer des programmes</strong><small>Fichier JSON (export de l’app ou programme) ou PDF Bodyland.</small><input type="file" accept=".json,application/json,.pdf,application/pdf" id="programFile"><small id="importStatus"></small><button value="cancel" formnovalidate>Annuler</button>',
  )
  const status = (msg: string) => {
    const el = document.getElementById('importStatus')
    if (el) el.textContent = msg
  }
  $<HTMLInputElement>('#programFile').onchange = async ev => {
    const file = (ev.target as HTMLInputElement).files?.[0]
    if (!file) return
    try {
      if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
        const plans = await readPdfPlans(file, status)
        previewPdfPlans(plans, () => confirmImport(plans, file.name))
      } else {
        let json: unknown
        try {
          json = JSON.parse(await file.text())
        } catch {
          throw new Error('ce fichier n’est pas un JSON valide')
        }
        confirmImport(parsePrograms(json), file.name)
      }
    } catch (e) {
      status('Import impossible : ' + ((e as Error)?.message || 'fichier illisible'))
    }
  }
}

/** Lists the programmes found, with checkboxes; imports the checked ones. */
function confirmImport(plans: Plan[], fileName: string): void {
  if (!plans.length) throw new Error('aucun programme dans ce fichier')
  const rows = plans
    .map((p, i) => {
      const sets = p.ex.reduce((n, e) => n + e.sets.length, 0)
      const replaces = findMatch(D.plans, p) >= 0 ? ' · <span class="tag">remplace l’existant</span>' : ''
      return `<label class="check"><input type="checkbox" data-i="${i}" checked><span><span>${esc(p.name)}</span><small>${p.ex.length} exercices · ${sets} séries${replaces}</small></span></label>`
    })
    .join('')
  openModal(
    `<strong>Importer des programmes</strong><small>${esc(fileName)}</small><div class="checklist">${rows}</div><button type="button" id="importOk" class="primary"></button><button value="cancel" formnovalidate>Annuler</button>`,
  )
  const boxes = [...document.querySelectorAll<HTMLInputElement>('.checklist input')]
  const ok = $<HTMLButtonElement>('#importOk')
  const chosen = () => boxes.filter(b => b.checked).map(b => plans[+b.dataset.i!])
  const update = () => {
    const n = chosen().length
    ok.textContent = n ? `Importer ${n} programme${n > 1 ? 's' : ''}` : 'Aucun programme sélectionné'
    ok.disabled = !n
  }
  boxes.forEach(b => (b.onchange = update))
  update()
  ok.onclick = () => {
    const picked = chosen()
    D.plans = mergePlans(D.plans, picked)
    save()
    ui.tab = 1
    ui.mode = ''
    ui.pg = 0
    ui.notice = `${picked.length} programme${picked.length > 1 ? 's importés' : ' importé'}.`
    $<HTMLDialogElement>('#modal').close('cancel')
    render()
  }
}

/** Index in `plans` of the programme `p` would replace: same id, else same name. */
function findMatch(plans: Plan[], p: Plan): number {
  const byId = plans.findIndex(q => q.id === p.id)
  return byId >= 0 ? byId : plans.findIndex(q => normName(q.name) === normName(p.name))
}

/** Adds `incoming` to `existing`; a programme with the same id or name is replaced in place. */
export function mergePlans(existing: Plan[], incoming: Plan[]): Plan[] {
  const out = existing.slice()
  for (const p of incoming) {
    const i = findMatch(out, p)
    if (i >= 0) out[i] = { ...p, id: out[i].id }
    else out.push(p)
  }
  return out
}

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/**
 * Reads programmes from parsed JSON: an app export (`{ plans: [...] }`, history and
 * current session are ignored), an array of programmes, or a single programme.
 * Throws an Error with a French message saying what is wrong.
 */
export function parsePrograms(z: unknown): Plan[] {
  const list = Array.isArray(z) ? z : isObj(z) && Array.isArray(z.plans) ? z.plans : isObj(z) && Array.isArray(z.ex) ? [z] : null
  if (!list) throw new Error('aucun programme trouvé (attendu : { "plans": [...] })')
  return list.map((p, i) => parsePlan(p, i))
}

function parsePlan(p: unknown, i: number): Plan {
  if (!isObj(p) || typeof p.name !== 'string' || !p.name.trim() || !Array.isArray(p.ex))
    throw new Error(`programme ${i + 1} invalide (il faut "name" et "ex")`)
  const name = p.name.trim()
  return { id: typeof p.id === 'string' && p.id ? p.id : uid(), name, ex: p.ex.map((e, j) => parseExercise(e, `« ${name} », exercice ${j + 1}`)) }
}

function parseExercise(e: unknown, where: string): Exercise {
  if (!isObj(e) || typeof e.name !== 'string' || !e.name.trim() || !Array.isArray(e.sets))
    throw new Error(`${where} invalide (il faut "name" et "sets")`)
  const rest = num(e.rest)
  return {
    name: e.name.trim(),
    rest: rest != null && rest >= 0 ? rest : 120,
    sets: e.sets.map((s, k) => parseSet(s, `${where}, série ${k + 1}`)),
  }
}

function parseSet(s: unknown, where: string): WorkSet {
  if (!isObj(s)) throw new Error(`${where} invalide`)
  const kg = s.kg == null ? null : num(s.kg)
  if (s.kg != null && (kg == null || kg < 0)) throw new Error(`${where} : "kg" doit être un nombre ou null`)
  const lo = num(s.repMin), hi = num(s.repMax)
  const reps = num(s.reps) ?? hi
  if (reps == null || reps < 0) throw new Error(`${where} : "reps" manquant`)
  const set: WorkSet = { kg, reps, done: false }
  if (lo != null && hi != null && lo <= hi) {
    set.repMin = lo
    set.repMax = hi
  }
  return set
}
