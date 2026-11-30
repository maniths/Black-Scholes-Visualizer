// Black-Scholes engine. Pure functions, no DOM. Rates and vol are DECIMALS (0.05 = 5%).

export interface Params { S: number; K: number; T: number; r: number; q: number; v: number }

export interface Result {
  d1: number; d2: number
  call: number; put: number
  deltaC: number; deltaP: number
  gamma: number; vega: number          // vega per 1.00 of vol (divide by 100 for per 1%)
  thetaC: number; thetaP: number       // per year (divide by 365 for per day)
  rhoC: number; rhoP: number           // per 1.00 of rate (divide by 100 for per 1%)
}

const SQRT2PI = 2.5066282746310002

export const pdf = (x: number) => Math.exp(-0.5 * x * x) / SQRT2PI

// Standard normal CDF, Hart algorithm (West 2005), ~1e-15 accuracy
export function cdf(x: number): number {
  const a = Math.abs(x)
  let c: number
  if (a > 37) c = 0
  else {
    const e = Math.exp(-0.5 * a * a)
    if (a < 7.07106781186547) {
      let b = 3.52624965998911e-2 * a + 0.700383064443688
      b = b * a + 6.37396220353165
      b = b * a + 33.912866078383
      b = b * a + 112.079291497871
      b = b * a + 221.213596169931
      b = b * a + 220.206867912376
      c = e * b
      b = 8.83883476483184e-2 * a + 1.75566716318264
      b = b * a + 16.064177579207
      b = b * a + 86.7807322029461
      b = b * a + 296.564248779674
      b = b * a + 637.333633378831
      b = b * a + 793.826512519948
      b = b * a + 440.413735824752
      c = c / b
    } else {
      let b = a + 0.65
      b = a + 4 / b
      b = a + 3 / b
      b = a + 2 / b
      b = a + 1 / b
      c = e / b / SQRT2PI
    }
  }
  return x > 0 ? 1 - c : c
}

// Full result: price + all Greeks (continuous dividend yield q)
export function bs(p: Params): Result {
  const { S, K, r, q } = p
  const T = Math.max(p.T, 1e-9)
  const v = Math.max(p.v, 1e-9)
  const rt = Math.sqrt(T)
  const sq = v * rt
  const d1 = (Math.log(S / K) + (r - q + 0.5 * v * v) * T) / sq
  const d2 = d1 - sq
  const eq = Math.exp(-q * T)
  const er = Math.exp(-r * T)
  const Nd1 = cdf(d1), Nd2 = cdf(d2), mNd1 = cdf(-d1), mNd2 = cdf(-d2)
  const nd1 = pdf(d1)
  const decay = -(S * eq * nd1 * v) / (2 * rt)
  return {
    d1, d2,
    call: S * eq * Nd1 - K * er * Nd2,
    put: K * er * mNd2 - S * eq * mNd1,
    deltaC: eq * Nd1,
    deltaP: -eq * mNd1,
    gamma: (eq * nd1) / (S * sq),
    vega: S * eq * nd1 * rt,
    thetaC: decay - r * K * er * Nd2 + q * S * eq * Nd1,
    thetaP: decay + r * K * er * mNd2 - q * S * eq * mNd1,
    rhoC: K * T * er * Nd2,
    rhoP: -K * T * er * mNd2,
  }
}

// Price only (cheap, used later for heatmaps and the 3D grid)
export function price(isCall: boolean, S: number, K: number, T: number, r: number, q: number, v: number): number {
  T = Math.max(T, 1e-9); v = Math.max(v, 1e-9)
  const sq = v * Math.sqrt(T)
  const d1 = (Math.log(S / K) + (r - q + 0.5 * v * v) * T) / sq
  const d2 = d1 - sq
  const eq = Math.exp(-q * T), er = Math.exp(-r * T)
  return isCall
    ? S * eq * cdf(d1) - K * er * cdf(d2)
    : K * er * cdf(-d2) - S * eq * cdf(-d1)
}

// Implied vol: Newton-Raphson inside a bisection bracket. Returns NaN if no solution exists.
export function impliedVol(isCall: boolean, target: number, S: number, K: number, T: number, r: number, q: number): number {
  T = Math.max(T, 1e-9)
  const eq = Math.exp(-q * T), er = Math.exp(-r * T)
  const floor = isCall ? Math.max(S * eq - K * er, 0) : Math.max(K * er - S * eq, 0)
  const cap = isCall ? S * eq : K * er
  if (!(target > floor + 1e-12) || !(target < cap)) return NaN

  let lo = 1e-4, hi = 5, v = 0.3
  for (let i = 0; i < 100; i++) {
    const diff = price(isCall, S, K, T, r, q, v) - target
    if (Math.abs(diff) < 1e-10) return v
    if (diff > 0) hi = v; else lo = v
    const d1 = (Math.log(S / K) + (r - q + 0.5 * v * v) * T) / (v * Math.sqrt(T))
    const vega = S * eq * pdf(d1) * Math.sqrt(T)
    let next = v - diff / vega
    if (!(vega > 1e-12) || next <= lo || next >= hi) next = 0.5 * (lo + hi)
    v = next
  }
  return v
}

// Newton-Raphson trace for display. Mirrors impliedVol step by step (same start, same bisection safeguard).
export interface IvStep { v: number; err: number; bisect: boolean }

export function ivTrace(isCall: boolean, target: number, S: number, K: number, T: number, r: number, q: number, maxSteps = 12): IvStep[] {
  T = Math.max(T, 1e-9)
  const eq = Math.exp(-q * T), er = Math.exp(-r * T)
  const floor = isCall ? Math.max(S * eq - K * er, 0) : Math.max(K * er - S * eq, 0)
  const cap = isCall ? S * eq : K * er
  if (!(target > floor + 1e-12) || !(target < cap)) return []

  const out: IvStep[] = []
  let lo = 1e-4, hi = 5, v = 0.3, bisect = false
  for (let i = 0; i < maxSteps; i++) {
    const diff = price(isCall, S, K, T, r, q, v) - target
    out.push({ v, err: diff, bisect })
    if (Math.abs(diff) < 1e-10) break
    if (diff > 0) hi = v; else lo = v
    const d1 = (Math.log(S / K) + (r - q + 0.5 * v * v) * T) / (v * Math.sqrt(T))
    const vega = S * eq * pdf(d1) * Math.sqrt(T)
    let next = v - diff / vega
    bisect = false
    if (!(vega > 1e-12) || next <= lo || next >= hi) { next = 0.5 * (lo + hi); bisect = true }
    v = next
  }
  return out
}
