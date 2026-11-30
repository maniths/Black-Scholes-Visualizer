import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import 'katex/dist/katex.min.css'
import katex from 'katex'
import './style.css'
import { $, state, markDirty, start, type Key } from './state'

import './summary'
import './math'
import './panels'
import './heatmaps'
import './surface'
import './iv'

const fields: { k: Key; label: string; sym: string; unit: string; min: number; max: number; step: number }[] = [
  { k: 'S', label: 'Spot price',            sym: 'S', unit: '',    min: 1,    max: 500, step: 0.5 },
  { k: 'K', label: 'Strike price',          sym: 'K', unit: '',    min: 1,    max: 500, step: 0.5 },
  { k: 'T', label: 'Maturity',              sym: 'T', unit: 'yrs', min: 0.01, max: 5,   step: 0.01 },
  { k: 'r', label: 'Risk-free rate',        sym: 'r', unit: '%',   min: -5,   max: 20,  step: 0.05 },
  { k: 'v', label: 'Volatility',            sym: '\\sigma', unit: '%', min: 1, max: 150, step: 0.5 },
  { k: 'q', label: 'Dividend yield',        sym: 'q', unit: '%',   min: 0,    max: 15,  step: 0.05 },
  { k: 'M', label: 'Market price (for IV)', sym: 'C', unit: '',    min: 0.01, max: 100, step: 0.01 },
]

// Sidebar inputs: number field + slider, kept in sync
for (const f of fields) {
  const row = document.createElement('div')
  row.className = 'field'
  row.innerHTML = `
    <label for="n-${f.k}"><span>${f.label}</span><span class="lsym"></span></label>
    <div class="ctl">
      <input id="n-${f.k}" type="number" inputmode="decimal" step="${f.step}" value="${state[f.k]}" aria-keyshortcuts="${f.k.toLowerCase()}">
      <span class="unit">${f.unit}</span>
      <kbd class="key">${f.k.toLowerCase()}</kbd>
    </div>
    <input id="s-${f.k}" type="range" min="${f.min}" max="${f.max}" step="${f.step}" value="${state[f.k]}">`
  katex.render(`(${f.sym})`, row.querySelector<HTMLElement>('.lsym')!, { throwOnError: false })
  $('inputs').append(row)

  const num = row.querySelector<HTMLInputElement>(`#n-${f.k}`)!
  const rng = row.querySelector<HTMLInputElement>(`#s-${f.k}`)!

  num.addEventListener('input', () => {
    const x = parseFloat(num.value)
    if (!isFinite(x)) return
    state[f.k] = x
    rng.value = String(x)
    markDirty()
  })
  rng.addEventListener('input', () => {
    const x = parseFloat(rng.value)
    state[f.k] = x
    num.value = String(x)
    markDirty()
  })
}

// keybindings
const shortcuts = new Map(fields.map((f) => [f.k.toLowerCase(), f.k]))
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const el = e.target as HTMLElement | null
  const tag = el?.tagName
  const typing =
    !!el?.isContentEditable || tag === 'TEXTAREA' || tag === 'SELECT' ||
    (tag === 'INPUT' && !/^(number|range)$/i.test((el as HTMLInputElement).type))
  if (typing) return
  const k = shortcuts.get(e.key.toLowerCase())
  if (!k) return
  e.preventDefault()
  const input = $<HTMLInputElement>(`n-${k}`)
  input.focus()
  input.select()
})

// Tabs
const tabs = [
  { id: 'pricing',  label: 'Pricing' },
  { id: 'greeks',   label: 'Greeks' },
  { id: 'payoff',   label: 'Payoff & P&L' },
  { id: 'curves',   label: 'Greeks curves' },
  { id: 'heatmaps', label: 'Heatmaps' },
  { id: 'surface',  label: 'Surface' },
  { id: 'iv',       label: 'Implied volatility' },
]

const sections = Array.from(document.querySelectorAll<HTMLElement>('.main > section'))
const tabBar = $('tabs')

const showTab = (id: string) => {
  for (const s of sections) s.hidden = s.dataset.tab !== id
  tabBar.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.tab === id))
  markDirty()
}

for (const t of tabs) {
  const btn = document.createElement('button')
  btn.textContent = t.label
  btn.dataset.tab = t.id
  btn.addEventListener('click', () => {
    showTab(t.id)
    window.scrollTo(0, 0)
    if (matchMedia('(max-width: 860px)').matches) btn.scrollIntoView({ inline: 'center', block: 'nearest' })
  })
  tabBar.append(btn)
}

// Mobile input
const side = document.querySelector<HTMLElement>('.side')!
const backdrop = document.createElement('div')
backdrop.className = 'sheet-backdrop'
document.body.append(backdrop)

const setSheet = (open: boolean) => {
  side.classList.toggle('open', open)
  backdrop.classList.toggle('open', open)
  document.body.classList.toggle('sheet-open', open)
}

const fab = document.createElement('button')
fab.className = 'fab'
fab.type = 'button'
fab.setAttribute('aria-label', 'Edit inputs')
fab.innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`
document.body.append(fab)

fab.addEventListener('click', () => setSheet(true))
backdrop.addEventListener('click', () => setSheet(false))
document.getElementById('close-inputs')!.addEventListener('click', () => setSheet(false))
addEventListener('keydown', (e) => { if (e.key === 'Escape') setSheet(false) })

showTab(tabs[0].id)
start()
