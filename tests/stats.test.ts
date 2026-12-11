import { describe, expect, it } from 'vitest'
import type { Listing } from '../shared/listing.ts'
import { collectStats, repoStats, starsIn } from '../scripts/lib/stats.ts'

// Friday 2026-12-11, midday UTC. Its week started on Sunday 2026-12-06.
const now = new Date('2026-12-11T12:00:00Z')
const SUNDAY = Date.parse('2026-12-06T00:00:00Z') / 1000
const WEEK = 7 * 86_400

/** GitHub's star history, newest week first: days run Sunday to Saturday. */
const history = [
  { week: SUNDAY, total: 15, days: [1, 2, 3, 4, 5, 0, 0] }, // Sun..Thu; Friday so far 0
  { week: SUNDAY - WEEK, total: 70, days: [10, 10, 10, 10, 10, 10, 10] },
]

function fake(repos: Record<string, { stars: number; forks?: number; fail?: 'meta' | 'history' }>): { f: typeof fetch; calls: string[] } {
  const calls: string[] = []
  const f = (async (input: string | URL) => {
    const url = String(input)
    calls.push(url)
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
    const m = /\/repos\/([^/]+\/[^/?]+)(\/stargazers\/history)?$/.exec(url)!
    const repo = repos[m[1]]
    if (!repo) return json({ message: 'Not Found' }, 404)
    if (!m[2]) return repo.fail === 'meta' ? json({}, 500) : json({ stargazers_count: repo.stars, forks_count: repo.forks ?? 0, pushed_at: '2026-12-10T00:00:00Z' })
    return repo.fail === 'history' ? json({}, 500) : json(history)
  }) as typeof fetch
  return { f, calls }
}

const listing = (id: string, repo: string) => ({ id, repo }) as Listing

describe('starsIn', () => {
  it('adds up today and the six days before it, and nothing earlier', async () => {
    // This week Sun-Fri: 1+2+3+4+5+0 = 15. Last week's Saturday (the 5th) is day seven: 10.
    const { f } = fake({ 'maker/app': { stars: 100 } })
    expect(await starsIn('maker/app', 7, { fetch: f, now })).toBe(25)
  })

  it("says nothing when GitHub doesn't answer", async () => {
    const { f } = fake({ 'maker/app': { stars: 1, fail: 'history' } })
    expect(await starsIn('maker/app', 7, { fetch: f, now })).toBeUndefined()
  })
})

describe('repoStats', () => {
  it('gives stars, stars this week, forks and the last push', async () => {
    const { f } = fake({ 'maker/app': { stars: 100, forks: 3 } })
    expect(await repoStats('maker/app', { fetch: f, now })).toEqual({ stars: 100, starsWeek: 25, forks: 3, pushedAt: '2026-12-10T00:00:00Z' })
  })

  it('says none this week for a repo with no stars, whatever the history says', async () => {
    const { f } = fake({ 'maker/app': { stars: 0 } })
    expect(await repoStats('maker/app', { fetch: f, now })).toMatchObject({ stars: 0, starsWeek: 0 })
  })

  it('still gives the totals when the week can’t be read', async () => {
    const { f } = fake({ 'maker/app': { stars: 2, fail: 'history' } })
    expect(await repoStats('maker/app', { fetch: f, now })).toEqual({ stars: 2, forks: 0, pushedAt: '2026-12-10T00:00:00Z' })
  })
})

describe('collectStats', () => {
  it('leaves out a listing GitHub has nothing on, and keeps the rest', async () => {
    const { f } = fake({ 'maker/one': { stars: 1 }, 'maker/two': { stars: 0, fail: 'meta' } })
    const got = await collectStats([listing('one', 'maker/one'), listing('two', 'maker/two'), listing('gone', 'maker/gone')], { fetch: f, now })
    expect(Object.keys(got)).toEqual(['one'])
  })
})
