// Top strip: call/put prices and Greeks, live
import katex from 'katex'
import { bs } from './bs'
import { $, onRender, params } from './state'

// Greek symbols shown beside each label
const symbols: [string, string][] = [
  ['sym-delta', '\\Delta'],
  ['sym-gamma', '\\Gamma'],
  ['sym-vega', '\\nu'],
  ['sym-theta', '\\Theta'],
  ['sym-rho', '\\rho'],
]
for (const [id, tex] of symbols) katex.render(tex, $(id), { throwOnError: false })

const f4 = (x: number) => (Number.isFinite(x) ? x.toFixed(4) : '—')
// Call value on top, put value below (colored via CSS)
const pair = (c: number, p: number) => `<span class="c">${f4(c)}</span><span class="p">${f4(p)}</span>`

onRender(() => {
  const r = bs(params())
  $('call').textContent = f4(r.call)
  $('put').textContent = f4(r.put)
  $('g-delta').innerHTML = pair(r.deltaC, r.deltaP)
  $('g-gamma').textContent = f4(r.gamma)
  $('g-vega').textContent = f4(r.vega / 100)                       // per 1% vol
  $('g-theta').innerHTML = pair(r.thetaC / 365, r.thetaP / 365)    // per day
  $('g-rho').innerHTML = pair(r.rhoC / 100, r.rhoP / 100)          // per 1% rate
})
