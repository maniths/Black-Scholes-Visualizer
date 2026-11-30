// Section 05: call and put price heatmaps (Spot x Volatility, Spot x Time)
import { price } from './bs'
import { markDirty, onRender, params } from './state'
import { COLORS } from './charts'
import { createHeatmap } from './heat'

const main = document.querySelector('.main')!
const NX = 64, NY = 40

const sec = document.createElement('section')
sec.dataset.tab = 'heatmaps'
sec.innerHTML = `
  <p class="sub">Option price over a grid of two inputs; all other inputs stay at their sidebar values. The ring marks the current inputs, the dotted line marks K. Hover a cell to read it.</p>
  <div class="seg"><button data-m="vol" class="on">Spot × Volatility</button><button data-m="time">Spot × Time</button></div>
  <div class="charts"></div>`
main.append(sec)
const host = sec.querySelector<HTMLElement>('.charts')!

function cell(title: string) {
  const d = document.createElement('div')
  d.className = 'chart'
  d.innerHTML = `<div class="chart-head"><span>${title}</span><em></em></div>`
  host.append(d)
  const em = d.querySelector('em')!
  const idle = 'hover a cell'
  em.textContent = idle
  return createHeatmap(d, 340, (t) => { em.textContent = t || idle })
}
const callMap = cell('Call')
const putMap = cell('Put')

const callVals = new Float64Array(NX * NY)
const putVals = new Float64Array(NX * NY)

let mode: 'vol' | 'time' = 'vol'
sec.querySelector('.seg')!.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button')
  if (!b) return
  mode = b.dataset.m as 'vol' | 'time'
  sec.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b))
  markDirty()
})

// Only compute while the section is on screen
let visible = false
new IntersectionObserver((es) => {
  visible = es[0].isIntersecting
  if (visible) markDirty()
}).observe(sec)

onRender(() => {
  if (!visible) return
  const p = params()
  const vol = mode === 'vol'

  // Axes: spot range matches the curve charts; vol/time ranges are fixed so the map doesn't jump
  let x0 = 0.4 * p.K
  const x1 = Math.max(1.6 * p.K, 1.25 * p.S)
  if (p.S < x0) x0 = 0.8 * p.S
  const y0 = vol ? Math.min(0.05, p.v * 0.8) : 0.01
  const y1 = vol ? Math.max(0.8, p.v * 1.25) : Math.max(2, p.T * 1.25)

  for (let j = 0; j < NY; j++) {
    const y = y0 + ((j + 0.5) / NY) * (y1 - y0)
    const T = vol ? p.T : y
    const v = vol ? y : p.v
    for (let i = 0; i < NX; i++) {
      const x = x0 + ((i + 0.5) / NX) * (x1 - x0)
      callVals[j * NX + i] = price(true, x, p.K, T, p.r, p.q, v)
      putVals[j * NX + i] = price(false, x, p.K, T, p.r, p.q, v)
    }
  }

  const base = {
    x0, x1, y0, y1, nx: NX, ny: NY,
    yMul: vol ? 100 : 1,
    yUnit: vol ? '%' : 'y',
    marker: { x: p.S, y: vol ? p.v : p.T },
    vline: { x: p.K, label: 'K' },
    hoverText: (x: number, y: number, val: number) =>
      `S ${x.toFixed(1)}   ${vol ? 'σ ' + (y * 100).toFixed(1) + '%' : 'T ' + y.toFixed(2) + 'y'}   →   ${val.toFixed(4)}`,
  }
  callMap.draw(callVals, { ...base, color: COLORS.call })
  putMap.draw(putVals, { ...base, color: COLORS.put })
})
