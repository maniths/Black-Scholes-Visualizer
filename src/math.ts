// KaTeX math panels. Symbolic formulas render once; substituted lines re-render only when their text changes.
import katex from 'katex'
import 'katex/dist/katex.min.css'
import { bs, cdf, pdf } from './bs'
import { onRender, params } from './state'

const R = String.raw

// Fixed decimals, never "-0.0000"
const f = (x: number, d = 4) => {
  if (!Number.isFinite(x)) return R`\text{n/a}`
  const s = x.toFixed(d)
  return /^-0\.?0*$/.test(s) ? s.slice(1) : s
}
// Same, but wraps negatives in parentheses for substitution
const g = (x: number, d = 4) => (f(x, d).startsWith('-') ? `(${f(x, d)})` : f(x, d))

// Render only if the TeX string changed
const tex = (el: HTMLElement, s: string) => {
  if (el.dataset.t === s) return
  el.dataset.t = s
  katex.render(s, el, { displayMode: true, throwOnError: false })
}

// Everything the panels need, computed once per frame
function calc() {
  const p = params()
  const r = bs(p)
  const T = Math.max(p.T, 1e-9)
  const v = Math.max(p.v, 1e-9)
  const { S, K, q } = p
  const rate = p.r
  const eq = Math.exp(-q * T)
  const er = Math.exp(-rate * T)
  const phi = pdf(r.d1)
  return {
    r, S, K, T, v, q, rate, eq, er, phi,
    d1: r.d1, d2: r.d2,
    Nd1: cdf(r.d1), Nd2: cdf(r.d2), Nmd1: cdf(-r.d1), Nmd2: cdf(-r.d2),
    decay: -(S * eq * phi * v) / (2 * Math.sqrt(T)),
  }
}
type C = ReturnType<typeof calc>

interface Block { title: string; note?: string; tip?: string; sym: string; live: (c: C) => string[] }

const pricing: Block[] = [
  {
    title: 'd1 and d2',
    note: 'Continuous dividend yield q.',
    sym: R`d_1 = \frac{\ln(S/K) + \left(r - q + \tfrac{1}{2}\sigma^2\right)T}{\sigma\sqrt{T}}, \qquad d_2 = d_1 - \sigma\sqrt{T}`,
    live: (c) => [
      R`d_1 = \frac{\ln\left(\frac{${f(c.S, 2)}}{${f(c.K, 2)}}\right) + \left(${g(c.rate)} - ${g(c.q)} + \frac{${g(c.v)}^{2}}{2}\right)\cdot ${f(c.T)}}{${g(c.v)}\sqrt{${f(c.T)}}} = \mathbf{${f(c.d1)}}`,
      R`d_2 = ${f(c.d1)} - ${g(c.v)}\sqrt{${f(c.T)}} = \mathbf{${f(c.d2)}}`,
    ],
  },
  {
    title: 'Call price',
    sym: R`C = S\,e^{-qT}\,N(d_1) - K\,e^{-rT}\,N(d_2)`,
    live: (c) => [
      R`e^{-qT} = ${f(c.eq)},\quad e^{-rT} = ${f(c.er)},\quad N(d_1) = ${f(c.Nd1)},\quad N(d_2) = ${f(c.Nd2)}`,
      R`C = ${f(c.S, 2)}\times ${f(c.eq)}\times ${f(c.Nd1)} - ${f(c.K, 2)}\times ${f(c.er)}\times ${f(c.Nd2)} = \mathbf{${f(c.r.call)}}`,
    ],
  },
  {
    title: 'Put price',
    sym: R`P = K\,e^{-rT}\,N(-d_2) - S\,e^{-qT}\,N(-d_1)`,
    live: (c) => [
      R`N(-d_1) = ${f(c.Nmd1)},\quad N(-d_2) = ${f(c.Nmd2)}`,
      R`P = ${f(c.K, 2)}\times ${f(c.er)}\times ${f(c.Nmd2)} - ${f(c.S, 2)}\times ${f(c.eq)}\times ${f(c.Nmd1)} = \mathbf{${f(c.r.put)}}`,
    ],
  },
  {
    title: 'Put-call parity',
    note: 'Sanity check: both sides must match.',
    sym: R`C - P = S\,e^{-qT} - K\,e^{-rT}`,
    live: (c) => [
      R`C - P = ${f(c.r.call)} - ${f(c.r.put)} = \mathbf{${f(c.r.call - c.r.put)}}`,
      R`S\,e^{-qT} - K\,e^{-rT} = ${f(c.S, 2)}\times ${f(c.eq)} - ${f(c.K, 2)}\times ${f(c.er)} = \mathbf{${f(c.S * c.eq - c.K * c.er)}}`,
    ],
  },
]

const greeks: Block[] = [
  {
    title: 'Delta',
    tip: 'How much the option price changes when the spot price moves by 1. Calls range from 0 to 1 and puts from −1 to 0.',
    sym: R`\Delta_C = e^{-qT}N(d_1), \qquad \Delta_P = -e^{-qT}N(-d_1) = \Delta_C - e^{-qT}`,
    live: (c) => [
      R`\Delta_C = ${f(c.eq)}\times ${f(c.Nd1)} = \mathbf{${f(c.r.deltaC)}}`,
      R`\Delta_P = -${f(c.eq)}\times ${f(c.Nmd1)} = \mathbf{${f(c.r.deltaP)}}`,
    ],
  },
  {
    title: 'Gamma',
    tip: 'How much delta changes when the spot price moves by 1. It is the same for calls and puts, and highest when the option is near the strike.',
    sym: R`\Gamma = \frac{e^{-qT}\,\varphi(d_1)}{S\,\sigma\sqrt{T}}, \qquad \varphi(x) = \frac{1}{\sqrt{2\pi}}e^{-x^2/2}`,
    live: (c) => [
      R`\varphi(d_1) = ${f(c.phi)}`,
      R`\Gamma = \frac{${f(c.eq)}\times ${f(c.phi)}}{${f(c.S, 2)}\times ${g(c.v)}\times\sqrt{${f(c.T)}}} = \mathbf{${f(c.r.gamma)}}`,
    ],
  },
  {
    title: 'Vega',
    tip: 'How much the option price changes when volatility rises by 1 percentage point. It is the same for calls and puts, and highest for at-the-money options with longer maturities.',
    sym: R`\nu = S\,e^{-qT}\,\varphi(d_1)\sqrt{T}`,
    live: (c) => [
      R`\nu = ${f(c.S, 2)}\times ${f(c.eq)}\times ${f(c.phi)}\times\sqrt{${f(c.T)}} = \mathbf{${f(c.r.vega)}} \;\Rightarrow\; ${f(c.r.vega / 100)}\text{ per }1\%\text{ vol}`,
    ],
  },
  {
    title: 'Theta',
    tip: 'How much value the option loses per day as time passes, all else equal. It is usually negative, though deep in-the-money puts can have positive theta.',
    sym: R`\begin{aligned}\Theta_C &= -\frac{S\,e^{-qT}\varphi(d_1)\,\sigma}{2\sqrt{T}} - r\,K\,e^{-rT}N(d_2) + q\,S\,e^{-qT}N(d_1) \\ \Theta_P &= -\frac{S\,e^{-qT}\varphi(d_1)\,\sigma}{2\sqrt{T}} + r\,K\,e^{-rT}N(-d_2) - q\,S\,e^{-qT}N(-d_1)\end{aligned}`,
    live: (c) => [
      R`\text{decay} = -\frac{${f(c.S, 2)}\times ${f(c.eq)}\times ${f(c.phi)}\times ${g(c.v)}}{2\sqrt{${f(c.T)}}} = ${f(c.decay)}`,
      R`\Theta_C = ${g(c.decay)} - ${g(c.rate)}\times ${f(c.K, 2)}\times ${f(c.er)}\times ${f(c.Nd2)} + ${g(c.q)}\times ${f(c.S, 2)}\times ${f(c.eq)}\times ${f(c.Nd1)} = \mathbf{${f(c.r.thetaC)}} \;\Rightarrow\; ${f(c.r.thetaC / 365)}\text{ per day}`,
      R`\Theta_P = ${g(c.decay)} + ${g(c.rate)}\times ${f(c.K, 2)}\times ${f(c.er)}\times ${f(c.Nmd2)} - ${g(c.q)}\times ${f(c.S, 2)}\times ${f(c.eq)}\times ${f(c.Nmd1)} = \mathbf{${f(c.r.thetaP)}} \;\Rightarrow\; ${f(c.r.thetaP / 365)}\text{ per day}`,
    ],
  },
  {
    title: 'Rho',
    tip: 'How much the option price changes when the risk-free rate rises by 1 percentage point. It is positive for calls and negative for puts.',
    sym: R`\rho_C = K\,T\,e^{-rT}N(d_2), \qquad \rho_P = -K\,T\,e^{-rT}N(-d_2)`,
    live: (c) => [
      R`\rho_C = ${f(c.K, 2)}\times ${f(c.T)}\times ${f(c.er)}\times ${f(c.Nd2)} = \mathbf{${f(c.r.rhoC)}} \;\Rightarrow\; ${f(c.r.rhoC / 100)}\text{ per }1\%\text{ rate}`,
      R`\rho_P = -${f(c.K, 2)}\times ${f(c.T)}\times ${f(c.er)}\times ${f(c.Nmd2)} = \mathbf{${f(c.r.rhoP)}} \;\Rightarrow\; ${f(c.r.rhoP / 100)}\text{ per }1\%\text{ rate}`,
    ],
  },
]

// Build the sections; symbolic part renders once here
const main = document.querySelector('.main')!
const boxes: { b: Block; box: HTMLElement }[] = []

function section(tab: string, blocks: Block[]) {
  const sec = document.createElement('section')
  sec.dataset.tab = tab
  for (const b of blocks) {
    const row = document.createElement('div')
    row.className = 'eq-row'
    const tip = b.tip
      ? `<span class="tip" tabindex="0"><svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M8 7v4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/><circle cx="8" cy="4.8" r="0.9" fill="currentColor"/></svg><span class="tip-body">${b.tip}</span></span>`
      : ''
    row.innerHTML = `
      <div class="eq-head"><div class="eq-title">${b.title}${tip}</div>${b.note ? `<div class="eq-note">${b.note}</div>` : ''}</div>
      <div class="eq-body"><div class="eq sym"></div><div class="live"></div></div>`
    tex(row.querySelector<HTMLElement>('.sym')!, b.sym)
    boxes.push({ b, box: row.querySelector<HTMLElement>('.live')! })
    sec.append(row)
  }
  main.append(sec)
}
section('pricing', pricing)
section('greeks', greeks)

// Live part: re-render only the lines whose text changed
onRender(() => {
  const c = calc()
  for (const { b, box } of boxes) {
    const lines = b.live(c)
    while (box.children.length < lines.length) {
      const d = document.createElement('div')
      d.className = 'eq'
      box.append(d)
    }
    lines.forEach((s, i) => tex(box.children[i] as HTMLElement, s))
  }
})
