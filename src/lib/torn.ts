// Torn paper edges. A sheet's edge is a CSS clip-path polygon drawn from seeded noise, so the same
// sheet tears the same way on every visit and no two sheets tear alike.

export type TornSide = 'top' | 'bottom' | 'both'

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** `steps + 1` depths between 0 and 1: a slow wander plus a fine jitter, like paper pulled by hand. */
export function tornProfile(seed: number, steps: number): number[] {
  const rnd = mulberry32(seed)
  const knots = Math.max(2, Math.ceil(steps / 6) + 1)
  const slow = Array.from({ length: knots + 1 }, () => rnd())
  const out: number[] = []
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * (knots - 1)
    const k = Math.floor(x)
    const f = x - k
    const ease = f * f * (3 - 2 * f)
    const wander = slow[k] * (1 - ease) + slow[k + 1] * ease
    out.push(Math.min(1, Math.max(0, wander * 0.6 + rnd() * 0.4)))
  }
  return out
}

const n = (v: number) => String(Math.round(v * 100) / 100)
const px = (v: number) => (Math.abs(v) < 0.005 ? '0' : `${n(v)}px`)
/** A length measured back from the far edge. */
const far = (v: number) => (Math.abs(v) < 0.005 ? '100%' : `calc(100% - ${n(v)}px)`)

const ARC = [0, 18, 36, 54, 72, 90].map((deg) => (deg * Math.PI) / 180)

export interface TornOptions {
  /** Which edge is torn. The other one is cut straight, with rounded corners. */
  side?: TornSide
  /** How many segments the torn edge has. */
  steps?: number
  /** How deep the tear bites, in pixels. */
  depth?: number
  /** Corner radius of the straight edge, in pixels. */
  radius?: number
}

/**
 * A `polygon(...)` for a box whose top, bottom or both edges are torn. Across is in percent, so the
 * sheet can be any width; the tear and the corners stay in pixels.
 */
export function tornPolygon(seed: number, { side = 'bottom', steps = 48, depth = 9, radius = 0 }: TornOptions = {}): string {
  const pts: string[] = []
  const r = radius

  if (side === 'bottom') {
    // Straight top edge: round the top-left corner, then the top-right.
    if (r > 0) {
      for (const a of ARC) pts.push(`${px(r - r * Math.cos(a))} ${px(r - r * Math.sin(a))}`)
      for (const a of ARC) pts.push(`${far(r - r * Math.sin(a))} ${px(r - r * Math.cos(a))}`)
    } else pts.push('0 0', '100% 0')
  } else {
    const top = tornProfile(seed ^ 0x9e3779b9, steps)
    top.forEach((d, i) => pts.push(`${n((i / steps) * 100)}% ${px(d * depth)}`))
  }

  if (side === 'top') {
    // Straight bottom edge: round the bottom-right corner, then the bottom-left.
    if (r > 0) {
      for (const a of ARC) pts.push(`${far(r - r * Math.cos(a))} ${far(r - r * Math.sin(a))}`)
      for (const a of ARC) pts.push(`${px(r - r * Math.sin(a))} ${far(r - r * Math.cos(a))}`)
    } else pts.push('100% 100%', '0 100%')
  } else {
    const bottom = tornProfile(seed, steps)
    for (let i = steps; i >= 0; i--) pts.push(`${n((i / steps) * 100)}% ${far(bottom[i] * depth)}`)
  }

  return `polygon(${pts.join(', ')})`
}
