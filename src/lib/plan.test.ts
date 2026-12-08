import { describe, expect, it } from 'vitest'
import { makePlan } from './plan'
import type { Report, Stack } from './types'

const stack = (over: Partial<Stack> = {}): Stack => ({
  kind: 'vite-react', root: '', label: 'Vite + React', noun: 'Vite + React app', supported: true,
  usesSupabase: false, usesRouter: false, outDir: 'dist', envVars: [], ...over,
})

const copies = (r: Report, host?: 'vercel' | 'netlify') =>
  makePlan(r, host).sections.flatMap((s) => s.steps.map((x) => x.copy).filter(Boolean))

describe('makePlan', () => {
  it('a clean Vite app goes straight to the host, with its build settings', () => {
    const plan = makePlan({ stack: stack(), findings: [] })
    expect(plan.blockers).toBe(0)
    expect(plan.sections.map((s) => s.id)).toEqual(['host', 'launch', 'domain'])
    expect(copies({ stack: stack(), findings: [] })).toEqual(['npm run build', 'dist'])
  })
  it('blockers come first, each with its prompt', () => {
    const plan = makePlan({
      stack: stack(),
      findings: [
        { id: 'a', severity: 'blocker', title: 'Bad thing', detail: '', files: ['x.js'], prompt: 'fix x' },
        { id: 'b', severity: 'warning', title: 'Meh', detail: '', files: [] },
      ],
    })
    expect(plan.blockers).toBe(1)
    expect(plan.sections[0]).toMatchObject({ id: 'fix', title: 'Fix one thing first', steps: [{ text: 'Bad thing (x.js).', prompt: 'fix x' }] })
  })
  it('subfolder, env vars and routing each add their steps', () => {
    const r = { stack: stack({ root: 'web', envVars: ['VITE_API_URL'], usesRouter: true }), findings: [] }
    expect(copies(r)).toEqual(['web', 'npm run build', 'dist', '{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }', 'VITE_API_URL'])
    expect(copies(r, 'netlify')).toContain('/*    /index.html   200')
  })
  it('a static site has nothing to build', () => {
    expect(copies({ stack: stack({ kind: 'static', outDir: '.' }), findings: [] })).toEqual(['.'])
  })
})
