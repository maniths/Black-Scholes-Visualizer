// Shared state + a single requestAnimationFrame loop. Panels register with onRender().
import type { Params } from './bs'

export type Key = 'S' | 'K' | 'T' | 'r' | 'v' | 'q' | 'M'

// r, v, q are stored in percent (as typed in the sidebar)
export const state: Record<Key, number> = { S: 100, K: 100, T: 1, r: 5, v: 20, q: 0, M: 10 }

// Engine-ready params (decimals)
export const params = (): Params => ({
  S: state.S, K: state.K, T: state.T,
  r: state.r / 100, q: state.q / 100, v: state.v / 100,
})

export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

const subs: (() => void)[] = []
let dirty = true

export const onRender = (fn: () => void) => { subs.push(fn) }
export const markDirty = () => { dirty = true }

export function start() {
  const frame = () => {
    if (dirty) {
      dirty = false
      for (const fn of subs) fn()
    }
    requestAnimationFrame(frame)
  }
  frame()
}
