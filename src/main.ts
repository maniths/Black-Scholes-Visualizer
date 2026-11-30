import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './style.css'
import { $, state, markDirty, start, type Key } from './state'

// Panels register themselves and append their sections in this order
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
  { k: 'v', label: 'Volatility',            sym: 'σ', unit: '%',   min: 1,    max: 150, step: 0.5 },
  { k: 'q', label: 'Dividend yield',        sym: 'q', unit: '%',   min: 0,    max: 15,  step: 0.05 },
  { k: 'M', label: 'Market price (for IV)', sym: 'C', unit: '',    min: 0.01, max: 100, step: 0.01 },
]

// Sidebar inputs: number field + slider, kept in sync
for (const f of fields) {
  const row = document.createElement('div')
  row.className = 'field'
  row.innerHTML = `
    <label for="n-${f.k}"><span>${f.label}</span><i>${f.sym}</i></label>
    <div class="ctl">
      <input id="n-${f.k}" type="number" step="${f.step}" value="${state[f.k]}">
      <span class="unit">${f.unit}</span>
    </div>
    <input id="s-${f.k}" type="range" min="${f.min}" max="${f.max}" step="${f.step}" value="${state[f.k]}">`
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

// Tabs: each section sets its own data-tab to match one of these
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
  btn.addEventListener('click', () => { showTab(t.id); window.scrollTo(0, 0) })
  tabBar.append(btn)
}

showTab(tabs[0].id)
start()
