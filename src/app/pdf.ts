import { form } from './dialogs.js'
import { newExercise, newPlan } from './store.js'
import type { Plan } from './types.js'
import { $, esc } from './util.js'

// pdf.js and tesseract.js are loaded from a CDN on first use.
const PDFJS_URL = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs'
const PDFJS_WORKER_URL = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs'
const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'

// The small part of the pdf.js and tesseract.js APIs used here.
interface Viewport {
  width: number
  height: number
}
interface PdfPage {
  getViewport(o: { scale: number }): Viewport
  render(o: { canvasContext: CanvasRenderingContext2D; viewport: Viewport }): { promise: Promise<void> }
}
interface PdfDocument {
  numPages: number
  getPage(n: number): Promise<PdfPage>
}
interface PdfJs {
  GlobalWorkerOptions: { workerSrc: string }
  getDocument(src: { data: ArrayBuffer }): { promise: Promise<PdfDocument> }
}
interface OcrWorker {
  recognize(image: HTMLCanvasElement): Promise<{ data: { text: string } }>
  terminate(): Promise<unknown>
}
declare global {
  interface Window {
    Tesseract?: { createWorker(lang: string): Promise<OcrWorker> }
  }
}

function loadTesseract(): Promise<void> {
  return new Promise((ok, no) => {
    if (window.Tesseract) return ok()
    const sc = document.createElement('script')
    sc.src = TESSERACT_URL
    sc.onload = () => ok()
    sc.onerror = no
    document.head.append(sc)
  })
}

/** Reads a Bodyland programme PDF with OCR; `status` receives progress messages. */
export async function readPdfPlans(file: File, status: (msg: string) => void): Promise<Plan[]> {
  status('Lecture du PDF… (la première fois nécessite Internet)')
  const pdfjs = (await import(PDFJS_URL)) as PdfJs
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
  await loadTesseract()
  const worker = await window.Tesseract!.createWorker('fra')
  const lines: string[] = []
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      status(`Lecture ${i}/${doc.numPages}`)
      const page = await doc.getPage(i)
      const viewport = page.getViewport({ scale: 2.5 })
      const canvas = document.createElement('canvas')
      canvas.width = viewport.width
      canvas.height = viewport.height
      await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise
      const result = await worker.recognize(canvas)
      lines.push(...result.data.text.split('\n'))
    }
  } finally {
    await worker.terminate()
  }
  const plans = parseBodyland(lines)
  if (!plans.length) throw new Error('aucune séance reconnue')
  return plans
}

/** Extracts plans from OCR lines: "SÉANCE A · Name" headers, then "Exercise 4 x 8 à 12" and "Repos 1 min 30". */
export function parseBodyland(lines: string[]): Plan[] {
  const plans: Plan[] = []
  let p: Plan | null = null
  for (const raw of lines) {
    const line = raw.trim()
    const head = line.match(/S[ÉE]ANCE\s+([A-Z])\s*[·.\-:]*\s*(.*)/i)
    if (head) {
      p = newPlan(head[2].trim() || 'Séance ' + head[1])
      plans.push(p)
      continue
    }
    if (!p) continue
    const rest = line.match(/repos\s*(\d+)\s*min(?:\s*(\d+))?/i)
    if (rest && p.ex.length) p.ex[p.ex.length - 1].rest = +rest[1] * 60 + (+rest[2] || 0)
    const match = line.match(/^(.*?)\s+(\d+)\s*[x×X]\s*(\d+)\s*(?:à|a|[-–])\s*(\d+)/i)
    if (!match) continue
    const name = match[1].trim()
    if (!name || name.length > 130) continue
    const n = +match[2], lo = +match[3], hi = +match[4]
    if (n < 1 || n > 20 || lo < 1 || hi < lo || hi > 100) continue
    const e = newExercise(name)
    e.rest = 90
    e.sets = Array.from({ length: n }, () => ({ kg: null, reps: hi, repMin: lo, repMax: hi, done: false }))
    p.ex.push(e)
  }
  return plans.filter(p => p.ex.length)
}

/** Steps through every exercise read from the PDF so the user can fix OCR mistakes, then calls `onAccept`. */
export function previewPdfPlans(plans: Plan[], onAccept: () => void): void {
  const val = (id: string) => $<HTMLInputElement>('#' + id).value
  let i = 0, j = 0
  function show(): void {
    const p = plans[i], e = p.ex[j]
    form().innerHTML = `<strong>Vérifier ${i + 1}/${plans.length} · ${esc(p.name)}</strong><small>Exercice ${j + 1}/${p.ex.length}</small><input id="pn" value="${esc(p.name)}"><input id="en" value="${esc(e.name)}"><label>Séries<input id="sn" type="number" min="1" max="20" value="${e.sets.length}"></label><label>Repos (secondes)<input id="rn" type="number" min="0" value="${e.rest}"></label><small>${e.sets[0].repMin}–${e.sets[0].repMax} répétitions</small><div class="row"><button type="button" id="prev">‹</button><button type="button" id="next">›</button></div><button type="button" id="accept" class="primary">Continuer</button><button value="cancel">Annuler</button>`
    const commit = () => {
      p.name = val('pn')
      e.name = val('en')
      e.rest = Math.max(0, +val('rn') || 0)
      e.sets = Array.from({ length: Math.max(1, Math.min(20, +val('sn') || 1)) }, () => ({ ...e.sets[0] }))
    }
    $('#prev').onclick = () => {
      commit()
      if (j > 0) j--
      else if (i > 0) {
        i--
        j = plans[i].ex.length - 1
      }
      show()
    }
    $('#next').onclick = () => {
      commit()
      if (j < p.ex.length - 1) j++
      else if (i < plans.length - 1) {
        i++
        j = 0
      }
      show()
    }
    $('#accept').onclick = () => {
      commit()
      onAccept()
    }
  }
  show()
}
