// Sections 03 and 04: payoff / P&L charts and Greek curves vs spot
import { bs, price } from './bs'
import { markDirty, onRender, params } from './state'
import { COLORS, createChart, type Series } from './charts'

const main = document.querySelector('.main')!
const N = 161
const buf = () => new Float64Array(N)

function cell(host: HTMLElement, title: string, note: string, h: number) {
  const d = document.createElement('div')
  d.className = 'chart'
  d.innerHTML = `<div class="chart-head"><span>${title}</span><em>${note}</em></div>`
  host.append(d)
  return createChart(d, h)
}

// 03 Payoff and P&L
const pay = document.createElement('section')
pay.dataset.tab = 'payoff'
pay.innerHTML = `
  <p class="sub">Option value against spot price. Dots mark the current spot; dotted verticals mark K and S. P&amp;L subtracts today's model price.</p>
  <div class="seg"><button data-m="value" class="on">Value</button><button data-m="pnl">P&amp;L</button></div>
  <div class="charts"></div>`
main.append(pay)
const payHost = pay.querySelector<HTMLElement>('.charts')!
const payCall = cell(payHost, 'Call', 'long 1 call', 300)
const payPut = cell(payHost, 'Put', 'long 1 put', 300)

let mode: 'value' | 'pnl' = 'value'
pay.querySelector('.seg')!.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button')
  if (!b) return
  mode = b.dataset.m as 'value' | 'pnl'
  pay.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b))
  markDirty()
})

// 04 Greeks curves
const gr = document.createElement('section')
gr.dataset.tab = 'curves'
gr.innerHTML = `
  <p class="sub">Each Greek against spot price. Dots mark the current spot. Units match the top strip.</p>
  <div class="charts"></div>`
main.append(gr)
const grHost = gr.querySelector<HTMLElement>('.charts')!
const cDelta = cell(grHost, 'Delta', 'dV / dS', 240)
const cGamma = cell(grHost, 'Gamma', 'd²V / dS²', 240)
const cVega = cell(grHost, 'Vega', 'per 1% vol', 240)
const cTheta = cell(grHost, 'Theta', 'per day', 240)
const cRho = cell(grHost, 'Rho', 'per 1% rate', 240)

// Data buffers, reused every frame
const xs = buf()
const exC = buf(), exP = buf(), hC = buf(), hP = buf(), nC = buf(), nP = buf()
const dC = buf(), dP = buf(), gm = buf(), vg = buf(), thC = buf(), thP = buf(), rhC = buf(), rhP = buf()

onRender(() => {
  const p = params()
  const T = Math.max(p.T, 1e-9)

  // Spot range: stable around K, widens only if S leaves it
  let lo = 0.4 * p.K
  const hi = Math.max(1.6 * p.K, 1.25 * p.S)
  if (p.S < lo) lo = 0.8 * p.S

  const cur = bs(p)
  const offC = mode === 'pnl' ? cur.call : 0
  const offP = mode === 'pnl' ? cur.put : 0

  const pp = { ...p }
  for (let i = 0; i < N; i++) {
    const x = lo + ((hi - lo) * i) / (N - 1)
    xs[i] = x
    exC[i] = Math.max(x - p.K, 0) - offC
    exP[i] = Math.max(p.K - x, 0) - offP
    hC[i] = price(true, x, p.K, T / 2, p.r, p.q, p.v) - offC
    hP[i] = price(false, x, p.K, T / 2, p.r, p.q, p.v) - offP
    pp.S = x
    const r = bs(pp)
    nC[i] = r.call - offC
    nP[i] = r.put - offP
    dC[i] = r.deltaC; dP[i] = r.deltaP
    gm[i] = r.gamma
    vg[i] = r.vega / 100
    thC[i] = r.thetaC / 365; thP[i] = r.thetaP / 365
    rhC[i] = r.rhoC / 100; rhP[i] = r.rhoP / 100
  }

  const o = { xs, vlines: [{ x: p.K, label: 'K' }, { x: p.S, label: 'S' }], dotX: p.S }

  const payoff = (col: string, ex: Float64Array, half: Float64Array, now: Float64Array): Series[] => [
    { ys: ex, color: COLORS.fg, alpha: 0.7, label: 'At expiry' },
    { ys: half, color: col, dash: [4, 4], alpha: 0.8, label: 'T/2' },
    { ys: now, color: col, label: 'Today', dot: true },
  ]
  payCall.draw(payoff(COLORS.call, exC, hC, nC), o)
  payPut.draw(payoff(COLORS.put, exP, hP, nP), o)

  const both = (c: Float64Array, pu: Float64Array): Series[] => [
    { ys: c, color: COLORS.call, label: 'Call', dot: true },
    { ys: pu, color: COLORS.put, label: 'Put', dot: true },
  ]
  const one = (y: Float64Array): Series[] => [{ ys: y, color: COLORS.fg, label: 'Call & put', dot: true }]

  cDelta.draw(both(dC, dP), o)
  cGamma.draw(one(gm), o)
  cVega.draw(one(vg), o)
  cTheta.draw(both(thC, thP), o)
  cRho.draw(both(rhC, rhP), o)
})

// Redraw once the Geist Mono font has loaded (canvas text needs it)
document.fonts?.ready.then(markDirty)
