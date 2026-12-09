import { describe, expect, it } from 'vitest'
import { allowedHost, listingStatus, pagesOwnerMatches, validateListing, type Listing } from '../shared/listing.ts'

const SHA = 'a'.repeat(40)
const base: Listing = {
  id: 'demo-app', name: 'Demo', tagline: 't', description: 'd', category: 'game',
  url: 'https://example-maker.github.io/demo/', repo: 'example-maker/demo', maker: 'example-maker',
  verifiedCommit: SHA, verifiedAt: '2026-12-01T00:00:00Z', listedAt: '2026-12-01T00:00:00Z', review: 'ok',
}

describe('allowedHost', () => {
  it('accepts GitHub Pages and Cloudflare Pages over https', () => {
    expect(allowedHost('https://someone.github.io/app/').ok).toBe(true)
    expect(allowedHost('https://my-app.pages.dev').ok).toBe(true)
    expect(allowedHost('https://preview.my-app.pages.dev').ok).toBe(true)
  })
  it('refuses other hosts, http, look-alikes and ports', () => {
    for (const u of ['https://example.com', 'http://someone.github.io', 'https://github.io.evil.com', 'https://evil.com/x.github.io', 'https://a.github.io:8443/', 'not a url']) {
      expect(allowedHost(u).ok, u).toBe(false)
    }
  })
})

it('github.io sites must belong to the repo owner', () => {
  expect(pagesOwnerMatches('https://example-maker.github.io/demo/', 'Example-Maker/demo')).toBe(true)
  expect(pagesOwnerMatches('https://someone-else.github.io/demo/', 'example-maker/demo')).toBe(false)
  expect(pagesOwnerMatches('https://demo.pages.dev', 'example-maker/demo')).toBe(true)
})

describe('validateListing', () => {
  it('accepts a good listing', () => expect(validateListing(base)).toEqual([]))
  it('explains what is wrong', () => {
    const errs = validateListing({ ...base, id: 'Bad Id', verifiedCommit: 'abc', category: 'spam', url: 'https://example.com' })
    expect(errs.join('\n')).toMatch(/id must be/)
    expect(errs.join('\n')).toMatch(/verifiedCommit/)
    expect(errs.join('\n')).toMatch(/category/)
    expect(errs.join('\n')).toMatch(/GitHub Pages/)
  })
  it('only takes previews from raw.githubusercontent.com', () => {
    expect(validateListing({ ...base, preview: 'https://tracker.example/x.png' })).toHaveLength(1)
  })
})

it('works out the status', () => {
  expect(listingStatus(base)).toBe('verified')
  expect(listingStatus({ ...base, latestCommit: SHA })).toBe('verified')
  expect(listingStatus({ ...base, latestCommit: 'b'.repeat(40) })).toBe('update-unverified')
  expect(listingStatus({ ...base, latestCommit: 'b'.repeat(40), siteUp: false })).toBe('down')
})
