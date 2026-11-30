// Section 06: 3D surface (three.js). Vertex buffers are mutated in place; renders only when something changed.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, DoubleSide, EdgesGeometry, GridHelper, Line,
  LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene,
  SphereGeometry, Vector3, WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { bs, price, type Params } from './bs'
import { COLORS } from './charts'
import { markDirty, onRender, params } from './state'

// ---------- Axes and metrics ----------
type AxisKey = 'S' | 'K' | 'T' | 'r' | 'v'
const AXES: Record<AxisKey, { label: string; mul: number }> = {
  S: { label: 'Spot', mul: 1 },
  K: { label: 'Strike', mul: 1 },
  T: { label: 'Maturity (yrs)', mul: 1 },
  r: { label: 'Rate (%)', mul: 100 },
  v: { label: 'Volatility (%)', mul: 100 },
}
const AXIS_KEYS = Object.keys(AXES) as AxisKey[]

// Axis ranges always contain the current value, so the marker stays on the surface
function range(k: AxisKey, p: Params): [number, number] {
  switch (k) {
    case 'S': return [Math.min(0.4 * p.K, 0.8 * p.S), Math.max(1.6 * p.K, 1.25 * p.S)]
    case 'K': return [Math.min(0.4 * p.S, 0.8 * p.K), Math.max(1.6 * p.S, 1.25 * p.K)]
    case 'T': return [0.02, Math.max(2, 1.25 * p.T)]
    case 'r': return [Math.min(0, p.r), Math.max(0.1, 1.25 * p.r + 0.01)]
    case 'v': return [Math.min(0.05, 0.8 * p.v), Math.max(0.8, 1.25 * p.v)]
  }
}

type MKey = 'call' | 'put' | 'deltaC' | 'deltaP' | 'gamma' | 'vega' | 'thetaC' | 'thetaP' | 'rhoC' | 'rhoP'
const NEUTRAL = '#9a9a9a'
const METRICS: { k: MKey; label: string; color: string }[] = [
  { k: 'call',   label: 'Call price',           color: COLORS.call },
  { k: 'put',    label: 'Put price',            color: COLORS.put },
  { k: 'deltaC', label: 'Call delta',           color: COLORS.call },
  { k: 'deltaP', label: 'Put delta',            color: COLORS.put },
  { k: 'gamma',  label: 'Gamma',                color: NEUTRAL },
  { k: 'vega',   label: 'Vega (per 1%)',        color: NEUTRAL },
  { k: 'thetaC', label: 'Call theta (per day)', color: COLORS.call },
  { k: 'thetaP', label: 'Put theta (per day)',  color: COLORS.put },
  { k: 'rhoC',   label: 'Call rho (per 1%)',    color: COLORS.call },
  { k: 'rhoP',   label: 'Put rho (per 1%)',     color: COLORS.put },
]

function metric(k: MKey, p: Params): number {
  if (k === 'call') return price(true, p.S, p.K, p.T, p.r, p.q, p.v)
  if (k === 'put') return price(false, p.S, p.K, p.T, p.r, p.q, p.v)
  const r = bs(p)
  switch (k) {
    case 'deltaC': return r.deltaC
    case 'deltaP': return r.deltaP
    case 'gamma': return r.gamma
    case 'vega': return r.vega / 100
    case 'thetaC': return r.thetaC / 365
    case 'thetaP': return r.thetaP / 365
    case 'rhoC': return r.rhoC / 100
    default: return r.rhoP / 100
  }
}

// ---------- Section + controls ----------
const main = document.querySelector('.main')!
const sec = document.createElement('section')
sec.dataset.tab = 'surface'
sec.innerHTML = `
  <p class="sub">Any metric over any two inputs; all other inputs stay at their sidebar values. The white point marks the current inputs.</p>
  <div class="sel">
    <label>Metric<select id="sf-m"></select></label>
    <label>X axis<select id="sf-x"></select></label>
    <label>Y axis<select id="sf-y"></select></label>
  </div>
  <div class="surf"></div>
  <p class="sub hint">Drag to rotate · right-drag to pan · Ctrl/⌘ + scroll or pinch to zoom</p>`
main.append(sec)

const host = sec.querySelector<HTMLElement>('.surf')!
const selM = sec.querySelector<HTMLSelectElement>('#sf-m')!
const selX = sec.querySelector<HTMLSelectElement>('#sf-x')!
const selY = sec.querySelector<HTMLSelectElement>('#sf-y')!
const opt = (v: string, t: string) => `<option value="${v}">${t}</option>`
selM.innerHTML = METRICS.map((m) => opt(m.k, m.label)).join('')
const axisOpts = AXIS_KEYS.map((k) => opt(k, AXES[k].label)).join('')
selX.innerHTML = axisOpts
selY.innerHTML = axisOpts

let mk: MKey = 'call'
let ax: AxisKey = 'S'
let ay: AxisKey = 'v'
selM.value = mk; selX.value = ax; selY.value = ay

selM.addEventListener('change', () => { mk = selM.value as MKey; markDirty() })
selX.addEventListener('change', () => {
  ax = selX.value as AxisKey
  if (ay === ax) { ay = AXIS_KEYS.find((k) => k !== ax)!; selY.value = ay }
  markDirty()
})
selY.addEventListener('change', () => {
  ay = selY.value as AxisKey
  if (ax === ay) { ax = AXIS_KEYS.find((k) => k !== ay)!; selX.value = ax }
  markDirty()
})

// ---------- Scene ----------
const H = 1                       // surface height in scene units
const N = 48                      // cells per side (N must be even)
const W1 = N + 1
const NV = W1 * W1

const scene = new Scene()
const camera = new PerspectiveCamera(38, 1, 0.1, 50)
camera.position.set(3.3, 2.3, 3.5)

const renderer = new WebGLRenderer({ antialias: true, alpha: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.setClearColor(0x000000, 0)
host.append(renderer.domElement)

const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true
controls.dampingFactor = 0.08
controls.target.set(0, 0.3, 0)
controls.minDistance = 2
controls.maxDistance = 9
controls.enableZoom = false       // zoom only with Ctrl/Cmd (or pinch), so plain scrolling still scrolls the page
host.addEventListener('wheel', (e) => { controls.enableZoom = e.ctrlKey || e.metaKey }, { capture: true, passive: true })
controls.update()

// Bounding box and floor grid
const box = new LineSegments(
  new EdgesGeometry(new BoxGeometry(2, H, 2)),
  new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22 }),
)
box.position.y = H / 2
scene.add(box)
const grid = new GridHelper(2, 8, 0xffffff, 0xffffff)
const gm = grid.material as LineBasicMaterial
gm.transparent = true
gm.opacity = 0.1
scene.add(grid)

// Surface mesh (vertex colors) + wire overlay sharing the same position buffer
const pos = new Float32Array(NV * 3)
const col = new Float32Array(NV * 3)
const vals = new Float64Array(NV)
const posAttr = new BufferAttribute(pos, 3)
const colAttr = new BufferAttribute(col, 3)

const tri: number[] = []
const wire: number[] = []
for (let j = 0; j < N; j++) {
  for (let i = 0; i < N; i++) {
    const a = j * W1 + i, b = a + 1, c = a + W1, d = c + 1
    tri.push(a, c, b, b, c, d)
    if (j % 2 === 0) wire.push(a, b)     // every 2nd row line
    if (i % 2 === 0) wire.push(a, c)     // every 2nd column line
  }
}
// closing lines on the far edges (N is even, so these land on the 2-step grid)
for (let i = 0; i < N; i++) wire.push(N * W1 + i, N * W1 + i + 1)
for (let j = 0; j < N; j++) wire.push(j * W1 + N, (j + 1) * W1 + N)

const geo = new BufferGeometry()
geo.setAttribute('position', posAttr)
geo.setAttribute('color', colAttr)
geo.setIndex(tri)
const mesh = new Mesh(geo, new MeshBasicMaterial({
  vertexColors: true, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
}))
mesh.frustumCulled = false
scene.add(mesh)

const wireGeo = new BufferGeometry()
wireGeo.setAttribute('position', posAttr)
wireGeo.setIndex(wire)
const wireMesh = new LineSegments(wireGeo, new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3 }))
wireMesh.frustumCulled = false
scene.add(wireMesh)

// Current-input marker with a drop line to the floor
const dot = new Mesh(new SphereGeometry(0.03, 16, 12), new MeshBasicMaterial({ color: 0xffffff, depthTest: false }))
dot.renderOrder = 10
scene.add(dot)
const dropPos = new Float32Array(6)
const dropAttr = new BufferAttribute(dropPos, 3)
const dropGeo = new BufferGeometry()
dropGeo.setAttribute('position', dropAttr)
const drop = new Line(dropGeo, new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }))
drop.frustumCulled = false
scene.add(drop)

// ---------- HTML labels projected from 3D ----------
const tags = new Map<string, { el: HTMLElement; pos: Vector3 }>()
function tag(id: string, x: number, y: number, z: number, strong = false) {
  const el = document.createElement('div')
  el.className = 'tag' + (strong ? ' strong' : '')
  host.append(el)
  tags.set(id, { el, pos: new Vector3(x, y, z) })
}
const setTag = (id: string, text: string) => {
  const t = tags.get(id)!
  if (t.el.textContent !== text) t.el.textContent = text
}
tag('xn', 0, 0, 1.34, true);   tag('x0', -1, 0, 1.14);    tag('x1', 1, 0, 1.14)
tag('yn', 1.34, 0, 0, true);   tag('y0', 1.14, 0, -1);    tag('y1', 1.14, 0, 1)
tag('zn', -1.15, H + 0.16, -1.15, true); tag('z0', -1.15, 0, -1.15); tag('z1', -1.15, H, -1.15)

// ---------- Update (data) ----------
const hexRGB = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const fmt = (v: number) => String(+v.toPrecision(3))
const lin = (c: number) => Math.pow(c / 255, 2.2)      // vertex colors are treated as linear by three.js

function update() {
  const p = params()
  const m = METRICS.find((x) => x.k === mk)!
  const [xa, xb] = range(ax, p)
  const [ya, yb] = range(ay, p)

  const q = { ...p }
  let zmin = Infinity, zmax = -Infinity
  for (let j = 0; j <= N; j++) {
    q[ay] = ya + ((yb - ya) * j) / N
    for (let i = 0; i <= N; i++) {
      q[ax] = xa + ((xb - xa) * i) / N
      const z = metric(m.k, q)
      vals[j * W1 + i] = z
      if (z < zmin) zmin = z
      if (z > zmax) zmax = z
    }
  }
  const span = zmax - zmin > 1e-12 ? zmax - zmin : 1

  // Positions and height-based colors (black -> color -> white)
  const base = hexRGB(m.color)
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      const k = j * W1 + i
      const t = (vals[k] - zmin) / span
      pos[3 * k] = -1 + (2 * i) / N
      pos[3 * k + 1] = t * H
      pos[3 * k + 2] = -1 + (2 * j) / N
      const u = t < 0.6 ? t / 0.6 : (t - 0.6) / 0.4
      for (let c = 0; c < 3; c++) {
        const v = t < 0.6 ? base[c] * u : base[c] + (255 - base[c]) * u
        col[3 * k + c] = lin(v)
      }
    }
  }
  posAttr.needsUpdate = true
  colAttr.needsUpdate = true

  // Marker at the current inputs
  const ux = Math.min(1, Math.max(0, (p[ax] - xa) / (xb - xa)))
  const uy = Math.min(1, Math.max(0, (p[ay] - ya) / (yb - ya)))
  const ut = Math.min(1, Math.max(0, (metric(m.k, p) - zmin) / span))
  const mx = -1 + 2 * ux, my = ut * H, mz = -1 + 2 * uy
  dot.position.set(mx, my, mz)
  dropPos.set([mx, 0, mz, mx, my, mz])
  dropAttr.needsUpdate = true

  // Labels
  setTag('xn', AXES[ax].label)
  setTag('x0', fmt(xa * AXES[ax].mul)); setTag('x1', fmt(xb * AXES[ax].mul))
  setTag('yn', AXES[ay].label)
  setTag('y0', fmt(ya * AXES[ay].mul)); setTag('y1', fmt(yb * AXES[ay].mul))
  setTag('zn', m.label)
  setTag('z0', fmt(Math.abs(zmin) < span * 1e-4 ? 0 : zmin)); setTag('z1', fmt(Math.abs(zmax) < span * 1e-4 ? 0 : zmax))
}

// ---------- Render loop: only draws when needed ----------
let needs = true
let visible = false
const v3 = new Vector3()

function render() {
  renderer.render(scene, camera)
  const w = host.clientWidth, h = host.clientHeight
  for (const t of tags.values()) {
    v3.copy(t.pos).project(camera)
    t.el.style.transform = `translate(${(v3.x * 0.5 + 0.5) * w}px, ${(-v3.y * 0.5 + 0.5) * h}px) translate(-50%, -50%)`
    t.el.style.opacity = v3.z < 1 ? '1' : '0'
  }
}

controls.addEventListener('change', () => { needs = true })
new ResizeObserver(() => {
  const w = host.clientWidth, h = host.clientHeight
  if (!w || !h) return
  renderer.setSize(w, h, false)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  needs = true
}).observe(host)

new IntersectionObserver((es) => {
  visible = es[0].isIntersecting
  if (visible) markDirty()
}).observe(sec)

onRender(() => {
  if (!visible) return
  update()
  needs = true
})

;(function loop() {
  controls.update()                       // keeps damping smooth
  if (visible && needs) { needs = false; render() }
  requestAnimationFrame(loop)
})()
