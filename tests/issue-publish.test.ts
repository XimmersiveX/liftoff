import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { CheckResult } from '../scripts/lib/check.ts'
import { LABELS, normaliseRepo, parseIssueForm, readSubmission, slugify } from '../scripts/lib/issue.ts'
import { commitMessage, freeId, newListing, parseApproval, publishedMessage, reverified } from '../scripts/lib/publish.ts'

const BODY = `### App name

Star Garden

### One line about it

Plant stars, watch them grow.

### Description

A slow little toy.
Two lines.

### Category

Toy

### Live site

https://example-maker.github.io/star-garden/

### Repository

https://github.com/example-maker/star-garden.git

### Anything else

_No response_`

const SHA = 'd'.repeat(40)
const check: CheckResult = {
  repo: 'example-maker/star-garden', url: 'https://example-maker.github.io/star-garden/', commit: SHA,
  defaultBranch: 'main', items: [], capabilities: [], outcome: 'ready',
}
const approval = { review: 'Looked at it.', maker: 'example-maker', issue: 7, at: '2026-12-09T10:00:00Z' }

describe('issue forms', () => {
  it('reads sections and empty answers', () => {
    const f = parseIssueForm(BODY)
    expect(f['Description']).toBe('A slow little toy.\nTwo lines.')
    expect(f['Anything else']).toBe('')
  })
  it('reads a submission', () => {
    const s = readSubmission(BODY)
    expect(s.ok && s.value).toMatchObject({ name: 'Star Garden', category: 'toy', repo: 'example-maker/star-garden' })
  })
  it('says what is wrong', () => {
    const s = readSubmission(BODY.replace('Toy', 'Spaceship').replace('https://github.com/example-maker/star-garden.git', 'my app'))
    expect(!s.ok && s.errors).toHaveLength(2)
  })
  it('normalises repo addresses', () => {
    expect(normaliseRepo('github.com/a/b/')).toBe('a/b')
    expect(normaliseRepo('https://github.com/a/b/tree/main')).toBe(null)
    expect(normaliseRepo('a/b')).toBe('a/b')
  })
  it('slugifies names', () => {
    expect(slugify('Café Racer: The Game!')).toBe('cafe-racer-the-game')
    expect(slugify('!!!')).toBe('app')
  })
})

describe('publishing', () => {
  it('makes a new listing pinned to the checked commit', () => {
    const s = readSubmission(BODY)
    if (!s.ok) throw new Error('bad fixture')
    const l = newListing(s.value, check, approval, new Set(['star-garden']))
    expect(l).toMatchObject({ id: 'star-garden-2', verifiedCommit: SHA, latestCommit: SHA, listedAt: approval.at, issue: 7 })
  })
  it('refuses a failed check', () => {
    const s = readSubmission(BODY)
    if (!s.ok) throw new Error('bad fixture')
    expect(() => newListing(s.value, { ...check, outcome: 'fail' }, approval, new Set())).toThrow()
  })
  it('re-verifies to a new commit and keeps the listing date', () => {
    const s = readSubmission(BODY)
    if (!s.ok) throw new Error('bad fixture')
    const old = { ...newListing(s.value, check, approval, new Set()), listedAt: '2026-01-01T00:00:00Z', latestCommit: 'e'.repeat(40) }
    const next = reverified(old, { ...check, commit: 'f'.repeat(40) }, { ...approval, at: '2026-12-10T00:00:00Z' })
    expect(next).toMatchObject({ verifiedCommit: 'f'.repeat(40), latestCommit: 'f'.repeat(40), listedAt: '2026-01-01T00:00:00Z' })
    expect(() => reverified(old, { ...check, repo: 'other/repo' }, approval)).toThrow()
  })
  it('finds a free id', () => expect(freeId('A', new Set(['a', 'a-2']))).toBe('a-3'))
})

describe('approvals', () => {
  it('reads the commit and a multi-line note', () => {
    expect(parseApproval('/approve 0937F6F Looked at the worker.\nIt caches its own files.')).toEqual({
      commit: '0937f6f', review: 'Looked at the worker.\nIt caches its own files.',
    })
  })
  it('refuses an approval without a commit or a note', () => {
    expect(parseApproval('/approve looks good')).toHaveProperty('error')
    expect(parseApproval('/approve 0937f6f')).toHaveProperty('error')
    expect(parseApproval('/approve 0937f6')).toHaveProperty('error')
    expect(parseApproval('/approved 0937f6f ok')).toHaveProperty('error')
  })
  it('writes the commit message and the reply', () => {
    const s = readSubmission(BODY)
    if (!s.ok) throw new Error('bad fixture')
    const l = newListing(s.value, check, approval, new Set())
    expect(commitMessage(l, 'new')).toBe(`List star-garden at ${SHA.slice(0, 7)} (#7)`)
    const reply = publishedMessage(l, 'verify', 'https://liftoff.example/')
    expect(reply).toContain('Updated and verified: **Star Garden** https://liftoff.example/app/star-garden')
    expect(reply).toContain('not a security audit')
  })
})

it('the issue forms use the labels the scripts read', () => {
  const labels = (f: string) => [...readFileSync(join(import.meta.dirname, '..', '.github', 'ISSUE_TEMPLATE', f), 'utf8').matchAll(/^\s+label: (.+)$/gm)].map((m) => m[1].trim())
  const listing = labels('listing.yml')
  for (const k of ['name', 'tagline', 'description', 'category', 'url', 'repo'] as const) expect(listing).toContain(LABELS[k])
  expect(labels('verify.yml')).toContain(LABELS.listing)
  expect(listing).not.toContain(LABELS.listing)
})

it('reports over-long text before review', () => {
  const s = readSubmission(BODY.replace('Plant stars, watch them grow.', 'x'.repeat(121)))
  expect(!s.ok && s.errors.join()).toMatch(/120/)
})
