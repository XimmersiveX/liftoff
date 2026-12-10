import { describe, expect, it } from 'vitest'
import type { Listing } from '../shared/listing.ts'
import { recheckListing } from '../scripts/lib/recheck.ts'

const A = 'a'.repeat(40)
const B = 'b'.repeat(40)
const listing: Listing = {
  id: 'demo', name: 'Demo', tagline: 't', description: 'd', category: 'game',
  url: 'https://example-maker.github.io/demo/', repo: 'example-maker/demo', maker: 'example-maker',
  verifiedCommit: A, latestCommit: A, siteUp: true, helpIssues: 0, firstIssues: 0, hasIssues: true, hasDiscussions: false, verifiedAt: '2026-12-01T00:00:00Z', listedAt: '2026-12-01T00:00:00Z', review: 'ok',
}
const now = new Date('2026-12-10T06:00:00Z')

interface Repo {
  help?: number
  first?: number
  hasIssues?: boolean
  hasDiscussions?: boolean
  license?: string
}

const issues = (n: number) => [...Array(n).keys()].map((i) => ({ number: i + 1 })).concat([{ number: 999, pull_request: {} } as never])

function fake(api: { status: number; sha?: string }, site: number | 'timeout', repo: Repo = { help: 0, first: 0, hasIssues: true, hasDiscussions: false }): typeof fetch {
  return (async (input: string | URL) => {
    const url = String(input)
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
    if (url.includes('/commits/')) return json(api.sha ? { sha: api.sha } : {}, api.status)
    if (url.includes('labels=help%20wanted')) return json(issues(repo.help ?? 0))
    if (url.includes('labels=good%20first%20issue')) return json(issues(repo.first ?? 0))
    if (url.startsWith('https://api.github.com/repos/')) return json({ has_issues: repo.hasIssues ?? true, has_discussions: repo.hasDiscussions ?? false, license: repo.license ? { spdx_id: repo.license } : null })
    if (site === 'timeout') throw new Error('timeout')
    return new Response('<html>', { status: site, headers: { 'content-type': 'text/html' } })
  }) as typeof fetch
}

describe('recheckListing', () => {
  it('returns null when nothing changed', async () => {
    expect(await recheckListing(listing, { fetch: fake({ status: 200, sha: A }, 200), now })).toBeNull()
  })
  it('notes a new commit (update unverified)', async () => {
    expect(await recheckListing(listing, { fetch: fake({ status: 200, sha: B }, 200), now })).toMatchObject({ latestCommit: B, siteUp: true, checkedAt: '2026-12-10T06:00:00Z' })
  })
  it('marks the site down when it does not answer', async () => {
    expect(await recheckListing(listing, { fetch: fake({ status: 200, sha: A }, 'timeout'), now })).toMatchObject({ siteUp: false })
  })
  it('marks it down when the repo is gone or private', async () => {
    expect(await recheckListing(listing, { fetch: fake({ status: 404 }, 200), now })).toMatchObject({ siteUp: false, latestCommit: A })
  })
  it('skips the night when GitHub has a bad moment', async () => {
    expect(await recheckListing(listing, { fetch: fake({ status: 502 }, 200), now })).toBeNull()
    expect(await recheckListing(listing, { fetch: fake({ status: 403 }, 200), now })).toBeNull()
  })
  it('counts help-wanted and good-first issues, leaving pull requests out', async () => {
    const r = await recheckListing(listing, { fetch: fake({ status: 200, sha: A }, 200, { help: 3, first: 1, hasDiscussions: true }), now })
    expect(r).toMatchObject({ helpIssues: 3, firstIssues: 1, hasDiscussions: true, latestCommit: A })
  })
  it('picks up a licence added after the review', async () => {
    expect(await recheckListing(listing, { fetch: fake({ status: 200, sha: A }, 200, { help: 0, first: 0, license: 'MIT' }), now })).toMatchObject({ license: 'MIT' })
  })
  it('drops issue counts when the repo turns issues off', async () => {
    const r = await recheckListing(listing, { fetch: fake({ status: 200, sha: A }, 200, { hasIssues: false }), now })
    expect(r).toMatchObject({ hasIssues: false })
    expect(r).not.toHaveProperty('helpIssues')
  })
})
