import { impliedVol, ivTrace, price } from '../src/bs'

// [isCall, S, K, T, r, q, true vol]
const cases: [boolean, number, number, number, number, number, number][] = [
  [true, 100, 100, 1, 0.05, 0, 0.2],
  [false, 100, 120, 0.5, 0.03, 0.01, 0.45],
  [true, 100, 200, 0.25, 0.02, 0, 0.6],
  [true, 100, 60, 2, 0.01, 0.02, 0.15],
]

let fail = 0
for (const [isCall, S, K, T, r, q, v] of cases) {
  const target = price(isCall, S, K, T, r, q, v)
  const tr = ivTrace(isCall, target, S, K, T, r, q, 100)
  const last = tr[tr.length - 1]
  const solved = impliedVol(isCall, target, S, K, T, r, q)
  const ok = tr.length > 0 && Math.abs(last.err) < 1e-9 && Math.abs(last.v - v) < 1e-6 && Math.abs(solved - v) < 1e-6
  if (!ok) fail++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${isCall ? 'call' : 'put '} K=${K} T=${T} vol=${v}  steps=${tr.length}  trace ends at ${last ? (last.v * 100).toFixed(6) : 'n/a'}%`)
}
console.log('impossible price ->', ivTrace(true, 500, 100, 100, 1, 0.05, 0).length, 'steps (expected 0)')
console.log(fail === 0 ? '\nALL PASS' : `\n${fail} FAILED`)
