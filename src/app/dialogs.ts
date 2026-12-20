import { render } from './render.js'
import { offlineStatus } from './offline.js'
import { showExercise, ui } from './state.js'
import { D, isBackup, newExercise, replaceData, save } from './store.js'
import type { Draft, Exercise } from './types.js'
import { $, clone, esc } from './util.js'

export const modal = (): HTMLDialogElement => $<HTMLDialogElement>('#modal')
export const form = (): HTMLFormElement => $<HTMLFormElement>('#form')

/** Shows the modal with `html` in its form; `onclose` runs when it closes. */
export function openModal(html: string, onclose: ((m: HTMLDialogElement) => void) | null = null): HTMLDialogElement {
  const m = modal()
  form().innerHTML = html
  m.onclose = onclose && (() => onclose(m))
  // Closing with Esc keeps the previous returnValue: reset it so a stale "ok" is not reused.
  m.returnValue = ''
  if (!m.open) m.showModal()
  return m
}

interface Field {
  label: string
  name: string
  value?: string
  type?: string
}

/** Asks for some values; `cb` runs on OK, then the app is saved and rendered. */
export function ask(title: string, fields: Field[], cb: (v: Record<string, string>) => void): void {
  const inputs = fields
    .map(f => `<label>${f.label}<input name="${f.name}" value="${esc(f.value ?? '')}"${f.type ? ` type="${f.type}"` : ''} required></label>`)
    .join('')
  openModal(
    `<strong>${title}</strong>${inputs}<button value="ok" class="primary">OK</button><button value="cancel" formnovalidate>Annuler</button>`,
    m => {
      if (m.returnValue !== 'ok') return
      cb(Object.fromEntries(new FormData(form())) as Record<string, string>)
      save()
      render()
    },
  )
}

/** Picks an existing exercise (with its last values) or creates one, and adds it to `x`. */
export function chooseExercise(x: Draft): void {
  const norm = (n: string) => n.trim().toLocaleLowerCase('fr')
  const recent = new Map<string, Exercise>()
  D.history
    .slice()
    .sort((a, b) => b.date - a.date)
    .forEach(s => s.ex.forEach(e => {
      if (!recent.has(norm(e.name))) recent.set(norm(e.name), e)
    }))
  const catalog = new Map(recent)
  D.plans.forEach(p => p.ex.forEach(e => {
    if (!catalog.has(norm(e.name))) catalog.set(norm(e.name), e)
  }))
  const options = (q = '') =>
    '<option value="">Choisir un exercice</option>' +
    [...catalog.values()]
      .filter(e => norm(e.name).includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
      .map(e => `<option value="${esc(e.name)}">${esc(e.name)}</option>`)
      .join('')

  openModal(
    `<strong>Ajouter un exercice</strong><label>Exercices existants<select id="existingEx">${options()}</select></label><label>Nom de l’exercice<input id="exerciseName" name="n" placeholder="Rechercher ou créer" autocomplete="off" required></label><small id="exerciseHint"></small><button value="ok" class="primary">Ajouter</button><button value="cancel" formnovalidate>Annuler</button>`,
    m => {
      const n = input.value.trim()
      if (m.returnValue !== 'ok' || !n) return
      const old = catalog.get(norm(n))
      const q = old ? clone(old) : newExercise(n)
      q.sets.forEach(s => (s.done = false))
      x.ex.push(q)
      showExercise(x.ex.length - 1)
      if (ui.mode === 'list') ui.mode = ui.origin
      save()
      render()
    },
  )
  const input = $<HTMLInputElement>('#exerciseName')
  const select = $<HTMLSelectElement>('#existingEx')
  const hint = $('#exerciseHint')
  const update = () => {
    const e = recent.get(norm(input.value))
    hint.textContent = e
      ? 'Dernière séance : ' + e.sets.map(s => `${s.kg ?? '—'} kg × ${s.reps}`).join(' · ')
      : catalog.has(norm(input.value)) ? 'Valeurs du programme' : 'Nouvel exercice'
  }
  select.onchange = () => {
    if (select.value) input.value = select.value
    update()
  }
  input.oninput = () => {
    select.innerHTML = options(norm(input.value))
    update()
  }
  update()
}

/** Exercise settings: name and rest time, plus deleting it. */
export function exerciseMenu(x: Draft, e: Exercise): void {
  openModal(
    `<strong>Exercice</strong><label>Nom<input name="name" value="${esc(e.name)}" required></label><label>Repos entre les séries (secondes)<input name="rest" type="number" min="0" step="5" inputmode="numeric" value="${e.rest}" required></label><button value="ok" class="primary">Enregistrer</button><button type="button" id="deleteExercise" class="red">Supprimer l’exercice</button><button value="cancel" formnovalidate>Annuler</button>`,
    m => {
      if (m.returnValue !== 'ok') return
      const v = new FormData(form())
      e.name = String(v.get('name')).trim() || e.name
      e.rest = Math.max(0, +String(v.get('rest')) || 0)
      save()
      render()
    },
  )
  $('#deleteExercise').onclick = () => {
    if (!confirm(`Supprimer « ${e.name} » ?`)) return
    x.ex.splice(x.ex.indexOf(e), 1)
    ui.ix = Math.max(0, Math.min(ui.ix, x.ex.length - 1))
    ui.sp = 0
    modal().close('cancel')
    save()
    render()
  }
}

export function openSettings(): void {
  const m = openModal(
    `<strong>Réglages</strong><small id="offlineStatus" role="status">${esc(offlineStatus)}</small><button type="button" id="export">Exporter une sauvegarde</button><label>Restaurer une sauvegarde<small> — remplace toutes les données</small><input type="file" id="import" accept=".json,application/json"></label><button>Fermer</button>`,
  )
  $('#export').onclick = () => {
    const u = URL.createObjectURL(new Blob([JSON.stringify(D)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = u
    a.download = 'training.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(u), 1000)
  }
  $<HTMLInputElement>('#import').onchange = async ev => {
    try {
      const file = (ev.target as HTMLInputElement).files?.[0]
      if (!file) return
      const z: unknown = JSON.parse(await file.text())
      if (!isBackup(z)) throw new Error('invalid backup')
      if (confirm('Remplacer les données locales ?')) {
        replaceData(z)
        save()
        m.close()
        render()
      }
    } catch {
      alert('Sauvegarde invalide')
    }
  }
}
