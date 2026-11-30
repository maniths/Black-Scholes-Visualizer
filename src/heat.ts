// Minimal Canvas 2D heatmap renderer: cells, axes, colorbar, marker, hover readout.
import { COLORS, nice } from './charts'

const FONT = "11px 'Geist Mono Variable', ui-monospace, monospace"

export interface HeatOpts {
  x0: number; x1: number; y0: number; y1: number
  nx: number; ny: number
  color: string                         // base hex of the ramp (black -> color -> white)
  yMul?: number; yUnit?: string         // y-axis display scale, e.g. 100 and '%'
  marker?: { x: number; y: number }
  vline?: { x: number; label: string }
  hoverText?: (x: number, y: number, v: number) => string
}

// 256-step color lookup per base color
const luts = new Map<string, string[]>()
function lut(hex: string) {
  let l = luts.get(hex)
  if (l) return l
  const b = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const mix = (a: number[], c: number[], u: number) => a.map((f, i) => Math.round(f + (c[i] - f) * u))
  l = []
  for (let k = 0; k < 256; k++) {
    const t = k / 255
    const c = t < 0.6 ? mix([0, 0, 0], b, t / 0.6) : mix(b, [255, 255, 255], (t - 0.6) / 0.4)
    l.push(`rgb(${c[0]},${c[1]},${c[2]})`)
  }
  luts.set(hex, l)
  return l
}

export function createHeatmap(host: HTMLElement, height: number, onHover: (text: string) => void) {
  const cv = document.createElement('canvas')
  cv.style.cssText = `display:block;width:100%;height:${height}px;cursor:crosshair`
  host.append(cv)
  const ctx = cv.getContext('2d')!
  const L = 54, R = 80, T = 12, B = 28

  let vals: Float64Array | null = null
  let opts: HeatOpts | null = null
  let hover: { px: number; py: number } | null = null

  function paint() {
    if (!vals || !opts) return
    const q = opts, v = vals

    // Size the backing store for the device pixel ratio
    const dpr = window.devicePixelRatio || 1
    const W = cv.clientWidth, H = height
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr) }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)

    const pw = W - L - R, ph = H - T - B
    const { nx, ny } = q
    let lo = Infinity, hi = -Infinity
    for (let k = 0; k < v.length; k++) { if (v[k] < lo) lo = v[k]; if (v[k] > hi) hi = v[k] }
    const span = hi - lo || 1
    const pal = lut(q.color)
    const X = (x: number) => L + ((x - q.x0) / (q.x1 - q.x0)) * pw
    const Y = (y: number) => T + (1 - (y - q.y0) / (q.y1 - q.y0)) * ph
    const cellX = (i: number) => L + Math.round((i * pw) / nx)
    const cellY = (j: number) => T + ph - Math.round((j * ph) / ny)

    // Cells (row 0 is the bottom)
    for (let j = 0; j < ny; j++) {
      const top = cellY(j + 1), bot = cellY(j)
      for (let i = 0; i < nx; i++) {
        ctx.fillStyle = pal[Math.round(((v[j * nx + i] - lo) / span) * 255)]
        ctx.fillRect(cellX(i), top, cellX(i + 1) - cellX(i), bot - top)
      }
    }
    ctx.strokeStyle = COLORS.grid
    ctx.lineWidth = 1
    ctx.strokeRect(L + 0.5, T + 0.5, pw - 1, ph - 1)

    // Axes
    ctx.font = FONT
    ctx.fillStyle = COLORS.faint
    ctx.strokeStyle = COLORS.axis
    const xt = nice(q.x0, q.x1, 6)
    ctx.textAlign = 'center'; ctx.textBaseline = 'top'
    for (const t of xt.ticks) {
      const x = Math.round(X(t)) + 0.5
      ctx.beginPath(); ctx.moveTo(x, T + ph); ctx.lineTo(x, T + ph + 4); ctx.stroke()
      ctx.fillText(t.toFixed(xt.dec), x, T + ph + 9)
    }
    const mul = q.yMul ?? 1
    const yt = nice(q.y0 * mul, q.y1 * mul, 5)
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle'
    for (const t of yt.ticks) {
      const y = Math.round(Y(t / mul)) + 0.5
      ctx.beginPath(); ctx.moveTo(L - 4, y); ctx.lineTo(L, y); ctx.stroke()
      ctx.fillText(t.toFixed(yt.dec) + (q.yUnit ?? ''), L - 8, y)
    }

    // Strike line
    if (q.vline && q.vline.x >= q.x0 && q.vline.x <= q.x1) {
      const x = Math.round(X(q.vline.x)) + 0.5
      ctx.setLineDash([2, 4])
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'
      ctx.beginPath(); ctx.moveTo(x, T); ctx.lineTo(x, T + ph); ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = COLORS.dim
      ctx.textAlign = 'left'; ctx.textBaseline = 'top'
      ctx.fillText(q.vline.label, x + 5, T + 4)
    }

    // Current-input ring
    if (q.marker) {
      ctx.beginPath()
      ctx.arc(X(q.marker.x), Y(q.marker.y), 5, 0, Math.PI * 2)
      ctx.fillStyle = '#000'; ctx.fill()
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke()
    }

    // Colorbar
    const bx = W - R + 18, bw = 8
    for (let k = 0; k < ph; k++) {
      ctx.fillStyle = pal[Math.round((1 - k / (ph - 1)) * 255)]
      ctx.fillRect(bx, T + k, bw, 1)
    }
    ctx.fillStyle = COLORS.faint
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'; ctx.fillText(hi.toFixed(2), bx + bw + 6, T)
    ctx.textBaseline = 'bottom'; ctx.fillText(lo.toFixed(2), bx + bw + 6, T + ph)

    // Hover: outline the cell and report its value
    let text = ''
    if (hover) {
      const i = Math.floor(((hover.px - L) / pw) * nx)
      const j = Math.floor((1 - (hover.py - T) / ph) * ny)
      if (i >= 0 && i < nx && j >= 0 && j < ny) {
        const top = cellY(j + 1), bot = cellY(j), left = cellX(i), right = cellX(i + 1)
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1
        ctx.strokeRect(left + 0.5, top + 0.5, right - left - 1, bot - top - 1)
        const xv = q.x0 + ((i + 0.5) / nx) * (q.x1 - q.x0)
        const yv = q.y0 + ((j + 0.5) / ny) * (q.y1 - q.y0)
        const val = v[j * nx + i]
        text = q.hoverText ? q.hoverText(xv, yv, val) : val.toFixed(4)
      }
    }
    onHover(text)
  }

  cv.addEventListener('pointermove', (e) => {
    const r = cv.getBoundingClientRect()
    hover = { px: e.clientX - r.left, py: e.clientY - r.top }
    paint()
  })
  cv.addEventListener('pointerleave', () => { hover = null; paint() })
  new ResizeObserver(() => paint()).observe(cv)

  return {
    draw(values: Float64Array, o: HeatOpts) { vals = values; opts = o; paint() },
  }
}
