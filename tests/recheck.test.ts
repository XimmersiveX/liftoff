import { describe, expect, it } from 'vitest'
import type { Listing } from '../shared/listing.ts'
import { recheckListing } from '../scripts/lib/recheck.ts'

const A = 'a'.repeat(40)
const B = 'b'.repeat(40)
const listing: Listing = {
  id: 'demo', name: 'Demo', tagline: 't', description: 'd', category: 'game',
  url: 'https://example-maker.github.io/demo/', repo: 'example-maker/demo', maker: 'example-maker',
  verifiedCommit: A, latestCommit: A, siteUp: true, verifiedAt: '2026-12-01T00:00:00Z', listedAt: '2026-12-01T00:00:00Z', review: 'ok',
}
const now = new Date('2026-12-10T06:00:00Z')

function fake(api: { status: number; sha?: string }, site: number | 'timeout'): typeof fetch {
  return (async (input: string | URL) => {
    const url = String(input)
    if (url.startsWith('https://api.github.com/')) return new Response(JSON.stringify(api.sha ? { sha: api.sha } : {}), { status: api.status })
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
})
