// Section 07: implied volatility (solver readout, IV vs price curve, Newton trace)
import katex from 'katex'
import { bs, impliedVol, ivTrace, price } from './bs'
import { COLORS, createChart, type Series } from './charts'
import { $, markDirty, onRender, params, state } from './state'

const R = String.raw
const N = 120
const main = document.querySelector('.main')!

const sec = document.createElement('section')
sec.dataset.tab = 'iv'
sec.innerHTML = `
  <p class="sub">Solves for the volatility that makes the Black–Scholes price equal the market price from the sidebar. Choose whether that price belongs to a call or a put.</p>
  <div class="seg"><button data-m="call" class="on">Call</button><button data-m="put">Put</button></div>
  <div class="iv-head">
    <div><span class="lbl">Implied volatility</span><span class="big" id="iv-val">—</span></div>
    <div class="g"><span class="lbl">Model vol</span><span class="val" id="iv-model">—</span></div>
    <div class="g"><span class="lbl">IV − model</span><span class="val" id="iv-diff">—</span></div>
    <div class="g"><span class="lbl">Market price</span><span class="val" id="iv-mkt">—</span></div>
    <div class="g"><span class="lbl">Model price</span><span class="val" id="iv-mp">—</span></div>
  </div>
  <p class="sub iv-note" id="iv-note"></p>
  <div class="charts"></div>
  <div class="eq-row">
    <div class="eq-head">
      <div class="eq-title">Newton–Raphson</div>
      <div class="eq-note">Start at σ = 30%. A step that leaves the bisection bracket, or a vanishing vega, is replaced by the midpoint. Shows up to 12 steps.</div>
    </div>
    <div class="eq-body"><div class="eq sym" id="iv-sym"></div><div id="iv-table"></div></div>
  </div>`
main.append(sec)

// Static formula, rendered once
katex.render(
  R`\begin{aligned} &\text{Solve } \mathrm{BS}(\sigma) = V_{\mathrm{mkt}} \text{ for } \sigma \\ &\sigma_{n+1} = \sigma_n - \frac{\mathrm{BS}(\sigma_n) - V_{\mathrm{mkt}}}{\nu(\sigma_n)}, \qquad \nu(\sigma) = S\,e^{-qT}\,\varphi(d_1)\sqrt{T} \end{aligned}`,
  $('iv-sym'),
  { displayMode: true, throwOnError: false },
)

// Chart
const cd = document.createElement('div')
cd.className = 'chart'
cd.innerHTML = `<div class="chart-head"><span>Implied volatility vs option price</span><em>σ (%) against price</em></div>`
sec.querySelector('.charts')!.append(cd)
const chart = createChart(cd, 320)

// Call / Put toggle
let isCall = true
sec.querySelector('.seg')!.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button')
  if (!b) return
  isCall = b.dataset.m === 'call'
  sec.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b))
  markDirty()
})

// Only compute while on screen
let visible = false
new IntersectionObserver((es) => {
  visible = es[0].isIntersecting
  if (visible) markDirty()
}).observe(sec)

const set = (id: string, t: string) => { const el = $(id); if (el.textContent !== t) el.textContent = t }
const pct = (x: number, d = 4) => (Number.isFinite(x) ? (x * 100).toFixed(d) + '%' : '—')

const xs = new Float64Array(N), ys = new Float64Array(N), mv = new Float64Array(N)

onRender(() => {
  if (!visible) return
  const p = params()
  const T = Math.max(p.T, 1e-9)
  const M = state.M
  const r = bs(p)
  const modelPx = isCall ? r.call : r.put

  // No-arbitrage bounds for the chosen option type
  const eq = Math.exp(-p.q * T), er = Math.exp(-p.r * T)
  const floor = isCall ? Math.max(p.S * eq - p.K * er, 0) : Math.max(p.K * er - p.S * eq, 0)
  const cap = isCall ? p.S * eq : p.K * er

  const iv = impliedVol(isCall, M, p.S, p.K, p.T, p.r, p.q)
  const ok = Number.isFinite(iv)

  // Readout
  set('iv-val', pct(iv))
  set('iv-model', pct(p.v, 2))
  set('iv-diff', ok ? `${iv >= p.v ? '+' : '−'}${Math.abs((iv - p.v) * 100).toFixed(4)} pts` : '—')
  set('iv-mkt', M.toFixed(4))
  set('iv-mp', modelPx.toFixed(4))
  set('iv-note',
    `A ${isCall ? 'call' : 'put'} price must lie between ${floor.toFixed(4)} and ${cap.toFixed(4)}.` +
    (ok ? '' : ' The market price is outside this range, so no implied volatility exists.'))

  // Curve: solve IV on a uniform price grid from just above the floor to the price at 150% vol
  const hi = price(isCall, p.S, p.K, T, p.r, p.q, 1.5)
  const lo = floor + 0.002 * (hi - floor)
  for (let i = 0; i < N; i++) {
    const x = lo + ((hi - lo) * i) / (N - 1)
    xs[i] = x
    const v = impliedVol(isCall, x, p.S, p.K, p.T, p.r, p.q)
    ys[i] = Number.isFinite(v) ? v * 100 : 0
    mv[i] = p.v * 100
  }
  const series: Series[] = [
    { ys, color: isCall ? COLORS.call : COLORS.put, label: 'Implied vol (%)', dot: true },
    { ys: mv, color: COLORS.fg, alpha: 0.55, dash: [4, 4], label: 'Model σ' },
  ]
  chart.draw(series, {
    xs,
    vlines: [{ x: M, label: 'Market' }, { x: modelPx, label: 'Model' }],
    dotX: ok ? M : undefined,
    includeZero: false,
  })

  // Newton trace table
  const steps = ivTrace(isCall, M, p.S, p.K, p.T, p.r, p.q)
  const rows = steps.length
    ? steps.map((s, i) =>
        `<tr><td>${i}</td><td>${(s.v * 100).toFixed(6)}%</td><td>${(s.err + M).toFixed(6)}</td><td>${s.err.toExponential(2)}</td><td>${i === 0 ? 'start' : s.bisect ? 'bisection' : 'Newton'}</td></tr>`).join('')
    : `<tr><td colspan="5">No solution for this price.</td></tr>`
  const html = `<table class="ivt"><thead><tr><th>n</th><th>vol</th><th>price</th><th>error</th><th>step</th></tr></thead><tbody>${rows}</tbody></table>`
  const tb = $('iv-table')
  if (tb.dataset.h !== html) { tb.dataset.h = html; tb.innerHTML = html }
})
