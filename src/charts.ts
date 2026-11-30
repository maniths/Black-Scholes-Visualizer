// Minimal Canvas 2D line-chart renderer. DPR-aware, redraws on resize.

export const COLORS = {
  call: '#8db4d9',
  put: '#d99a7e',
  fg: '#ffffff',
  dim: 'rgba(255,255,255,0.55)',
  faint: 'rgba(255,255,255,0.32)',
  grid: 'rgba(255,255,255,0.07)',
  axis: 'rgba(255,255,255,0.28)',
}
const FONT = "11px 'Geist Mono Variable', ui-monospace, monospace"

export interface Series { ys: ArrayLike<number>; color: string; label?: string; dash?: number[]; width?: number; alpha?: number; dot?: boolean }
export interface VLine { x: number; label: string }
export interface Opts { xs: ArrayLike<number>; vlines?: VLine[]; dotX?: number; includeZero?: boolean }

// "Nice" tick positions and the decimals needed to print them
function nice(lo: number, hi: number, target: number) {
  const raw = (hi - lo) / target
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const k = raw / mag
  const step = (k < 1.5 ? 1 : k < 3 ? 2 : k < 7 ? 5 : 10) * mag
  const ticks: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v)
  const dec = Math.max(0, Math.ceil(-Math.log10(step) - 1e-9))
  return { ticks, dec }
}

export function createChart(host: HTMLElement, height = 260) {
  const cv = document.createElement('canvas')
  cv.style.cssText = `display:block;width:100%;height:${height}px`
  host.append(cv)
  const ctx = cv.getContext('2d')!
  let redraw: (() => void) | null = null
  new ResizeObserver(() => redraw?.()).observe(cv)

  function draw(series: Series[], o: Opts) {
    redraw = () => draw(series, o)

    // Size the backing store for the device pixel ratio
    const dpr = window.devicePixelRatio || 1
    const W = cv.clientWidth, H = height
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr) }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)

    const L = 54, R = 14, T = 30, B = 28
    const pw = W - L - R, ph = H - T - B
    const xs = o.xs, n = xs.length
    const x0 = xs[0], x1 = xs[n - 1]

    // Y domain from all series
    let lo = Infinity, hi = -Infinity
    for (const s of series) for (let i = 0; i < n; i++) { const y = s.ys[i]; if (y < lo) lo = y; if (y > hi) hi = y }
    if (o.includeZero !== false) { lo = Math.min(lo, 0); hi = Math.max(hi, 0) }
    if (hi - lo < 1e-12) hi = lo + 1
    const pad = (hi - lo) * 0.06
    lo -= pad; hi += pad

    const X = (x: number) => L + ((x - x0) / (x1 - x0)) * pw
    const Y = (y: number) => T + (1 - (y - lo) / (hi - lo)) * ph

    ctx.font = FONT
    ctx.lineWidth = 1

    // Horizontal grid + y labels
    const yt = nice(lo, hi, 5)
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle'
    for (const t of yt.ticks) {
      const y = Math.round(Y(t)) + 0.5
      ctx.strokeStyle = t === 0 ? COLORS.axis : COLORS.grid
      ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(W - R, y); ctx.stroke()
      ctx.fillStyle = COLORS.faint
      ctx.fillText(t.toFixed(yt.dec), L - 8, y)
    }

    // X labels
    const xt = nice(x0, x1, 6)
    ctx.textAlign = 'center'; ctx.textBaseline = 'top'
    for (const t of xt.ticks) {
      const x = Math.round(X(t)) + 0.5
      ctx.strokeStyle = COLORS.axis
      ctx.beginPath(); ctx.moveTo(x, H - B); ctx.lineTo(x, H - B + 4); ctx.stroke()
      ctx.fillStyle = COLORS.faint
      ctx.fillText(t.toFixed(xt.dec), x, H - B + 9)
    }

    // Vertical markers (K, S)
    ctx.setLineDash([2, 4])
    ctx.textAlign = 'left'; ctx.textBaseline = 'top'
    ;(o.vlines ?? []).forEach((v, i) => {
      if (v.x < x0 || v.x > x1) return
      const x = Math.round(X(v.x)) + 0.5
      ctx.strokeStyle = COLORS.faint
      ctx.beginPath(); ctx.moveTo(x, T); ctx.lineTo(x, H - B); ctx.stroke()
      ctx.fillStyle = COLORS.dim
      ctx.fillText(v.label, x + 5, T + 4 + i * 13)
    })
    ctx.setLineDash([])

    // Curves
    ctx.lineJoin = 'round'
    for (const s of series) {
      ctx.beginPath()
      for (let i = 0; i < n; i++) i ? ctx.lineTo(X(xs[i]), Y(s.ys[i])) : ctx.moveTo(X(xs[i]), Y(s.ys[i]))
      ctx.strokeStyle = s.color
      ctx.globalAlpha = s.alpha ?? 1
      ctx.lineWidth = s.width ?? 1.5
      ctx.setLineDash(s.dash ?? [])
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    ctx.setLineDash([])

    // Dot at the current spot
    if (o.dotX !== undefined) {
      for (const s of series) {
        if (!s.dot) continue
        const i = Math.round(((o.dotX - x0) / (x1 - x0)) * (n - 1))
        if (i < 0 || i >= n) continue
        ctx.beginPath()
        ctx.arc(X(xs[i]), Y(s.ys[i]), 3.5, 0, Math.PI * 2)
        ctx.fillStyle = '#000'; ctx.fill()
        ctx.strokeStyle = s.color; ctx.lineWidth = 1.5; ctx.stroke()
      }
    }

    // Legend, top-left
    let lx = L
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
    for (const s of series) {
      if (!s.label) continue
      ctx.strokeStyle = s.color
      ctx.globalAlpha = s.alpha ?? 1
      ctx.lineWidth = 1.5
      ctx.setLineDash(s.dash ?? [])
      ctx.beginPath(); ctx.moveTo(lx, 12); ctx.lineTo(lx + 16, 12); ctx.stroke()
      ctx.globalAlpha = 1
      ctx.setLineDash([])
      ctx.fillStyle = COLORS.dim
      ctx.fillText(s.label, lx + 22, 12)
      lx += 22 + ctx.measureText(s.label).width + 20
    }
  }

  return { draw }
}
export { nice }
