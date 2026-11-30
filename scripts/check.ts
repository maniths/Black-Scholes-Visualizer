import { bs, cdf, price, impliedVol } from '../src/bs'

let fail = 0
const t = (name: string, got: number, exp: number, tol = 1e-4) => {
  const ok = Math.abs(got - exp) <= tol
  if (!ok) fail++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(30)} got ${got.toFixed(8)}  expected ${exp.toFixed(8)}`)
}

// Normal CDF
t('cdf(0)', cdf(0), 0.5, 1e-12)
t('cdf(1.96)', cdf(1.96), 0.9750021, 1e-6)
t('cdf(-1.96)', cdf(-1.96), 0.0249979, 1e-6)

// Textbook case: S=K=100, T=1, r=5%, vol=20%, q=0
const a = bs({ S: 100, K: 100, T: 1, r: 0.05, q: 0, v: 0.2 })
t('d1', a.d1, 0.35, 1e-9)
t('d2', a.d2, 0.15, 1e-9)
t('call', a.call, 10.450584)
t('put', a.put, 5.573526)
t('delta call', a.deltaC, 0.636831)
t('gamma', a.gamma, 0.018762)
t('vega (per 1.00)', a.vega, 37.524, 1e-3)
t('theta call (per year)', a.thetaC, -6.41405, 1e-3)
t('rho call', a.rhoC, 53.2325, 1e-3)
t('rho put', a.rhoP, -41.8905, 1e-3)

// Put-call parity and delta relation with dividends
const S = 87, K = 95, T = 0.6, r = 0.03, q = 0.02, v = 0.35
const b = bs({ S, K, T, r, q, v })
t('parity C-P = Se^-qT - Ke^-rT', b.call - b.put, S * Math.exp(-q * T) - K * Math.exp(-r * T), 1e-10)
t('delta C - delta P = e^-qT', b.deltaC - b.deltaP, Math.exp(-q * T), 1e-12)
t('price() matches bs() call', price(true, S, K, T, r, q, v), b.call, 1e-12)
t('price() matches bs() put', price(false, S, K, T, r, q, v), b.put, 1e-12)

// Implied vol round-trips
const pc = price(true, 100, 110, 0.5, 0.04, 0.01, 0.35)
const pp = price(false, 100, 110, 0.5, 0.04, 0.01, 0.35)
t('IV call round-trip', impliedVol(true, pc, 100, 110, 0.5, 0.04, 0.01), 0.35, 1e-8)
t('IV put round-trip', impliedVol(false, pp, 100, 110, 0.5, 0.04, 0.01), 0.35, 1e-8)
t('IV deep OTM call', impliedVol(true, price(true, 100, 200, 0.25, 0.02, 0, 0.6), 100, 200, 0.25, 0.02, 0), 0.6, 1e-6)
console.log('IV impossible price ->', impliedVol(true, 500, 100, 100, 1, 0.05, 0), '(expected NaN)')

console.log(fail === 0 ? '\nALL PASS' : `\n${fail} FAILED`)
