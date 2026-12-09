import { describe, expect, it } from 'vitest'
import { tornPolygon, tornProfile } from './torn.ts'

describe('tornProfile', () => {
  it('gives the same edge for the same seed, and a different one for another', () => {
    expect(tornProfile(7, 24)).toEqual(tornProfile(7, 24))
    expect(tornProfile(7, 24)).not.toEqual(tornProfile(8, 24))
  })

  it('stays between 0 and 1 and has one depth per point', () => {
    const p = tornProfile(123, 40)
    expect(p).toHaveLength(41)
    expect(Math.min(...p)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...p)).toBeLessThanOrEqual(1)
    expect(new Set(p).size).toBeGreaterThan(20)
  })
})

describe('tornPolygon', () => {
  const points = (polygon: string) => polygon.slice('polygon('.length, -1).split(', ')

  it('tears the bottom and leaves the top straight', () => {
    const pts = points(tornPolygon(1, { steps: 10 }))
    expect(pts.slice(0, 2)).toEqual(['0 0', '100% 0'])
    expect(pts).toHaveLength(2 + 11)
    expect(pts[2]).toMatch(/^100% (100%|calc\(100% - [\d.]+px\))$/)
    expect(pts.at(-1)).toMatch(/^0% /)
  })

  it('tears the top and leaves the bottom straight', () => {
    const pts = points(tornPolygon(1, { side: 'top', steps: 10 }))
    expect(pts).toHaveLength(11 + 2)
    expect(pts.slice(-2)).toEqual(['100% 100%', '0 100%'])
  })

  it('never tears deeper than asked', () => {
    const depths = [...tornPolygon(5, { side: 'both', steps: 60, depth: 6 }).matchAll(/([\d.]+)px/g)].map((m) => Number(m[1]))
    expect(depths.length).toBeGreaterThan(60)
    expect(Math.max(...depths)).toBeLessThanOrEqual(6)
  })

  it('rounds the corners of the straight edge', () => {
    const pts = points(tornPolygon(1, { steps: 10, radius: 24 }))
    expect(pts[0]).toBe('0 24px')
    expect(pts[5]).toBe('24px 0')
    expect(pts[6]).toBe('calc(100% - 24px) 0')
    expect(pts[11]).toBe('100% 24px')
    const up = points(tornPolygon(1, { side: 'top', steps: 10, radius: 24 }))
    expect(up.at(-1)).toBe('0 calc(100% - 24px)')
  })
})
