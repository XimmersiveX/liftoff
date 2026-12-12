import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { CheckResult } from '../scripts/lib/check.ts'
import { HELP_KINDS } from '../shared/listing.ts'
import { LABELS, isDetailsForm, normaliseRepo, parseIssueForm, parseTags, readDetails, readSubmission, slugify, ticked } from '../scripts/lib/issue.ts'
import { Refusal, commitMessage, freeId, isPlainApproval, newListing, parseApproval, publishedMessage, reverified, withDetails } from '../scripts/lib/publish.ts'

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
    expect(() => newListing(s.value, { ...check, outcome: 'fail' }, approval, new Set())).toThrow(Refusal)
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
  it('turns down an approval without a note quietly: the reply says why, the run succeeds, nothing to commit', () => {
    const dir = mkdtempSync(join(tmpdir(), 'liftoff-publish-'))
    writeFileSync(join(dir, 'body.md'), BODY)
    writeFileSync(join(dir, 'comment.md'), '/approve 0937f6f')
    const args = ['scripts/listing.ts', 'publish', '--body-file', join(dir, 'body.md'), '--comment-file', join(dir, 'comment.md'),
      '--issue', '7', '--maker', 'example-maker', '--out', join(dir, 'reply.md'), '--message-file', join(dir, 'message.txt')]
    // Throws if the command exits non-zero, which is what made GitHub report a failed run.
    execFileSync(process.execPath, args, { cwd: join(import.meta.dirname, '..'), stdio: 'pipe' })
    expect(readFileSync(join(dir, 'reply.md'), 'utf8')).toContain('Not published: Add a review note')
    expect(existsSync(join(dir, 'message.txt'))).toBe(false)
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

const HELP = `

### Tags

Puzzle, Pixel Art; #music

### Looking for help

- [X] Art
- [ ] Code
- [x] Sound

### What help you need

Someone to draw tiles and make a few loops.`

describe('tags and help', () => {
  it('reads tags and the ticked kinds of help', () => {
    const s = readSubmission(BODY + HELP)
    expect(s.ok && s.value).toMatchObject({ tags: ['puzzle', 'pixel-art', 'music'], help: { kinds: ['art', 'sound'], note: 'Someone to draw tiles and make a few loops.' } })
  })
  it('leaves both out when nothing is given', () => {
    const s = readSubmission(BODY)
    expect(s.ok && 'tags' in s.value).toBe(false)
    expect(s.ok && 'help' in s.value).toBe(false)
  })
  it('needs a note when help is ticked, and at most five tags', () => {
    const s = readSubmission(BODY + HELP.replace('Someone to draw tiles and make a few loops.', '_No response_').replace('Puzzle, Pixel Art; #music', 'a, b, c, d, e, f'))
    expect(!s.ok && s.errors.join(' ')).toMatch(/What help you need.*|most is 5/)
    expect(!s.ok && s.errors.length).toBe(2)
  })
  it('refuses odd tags', () => expect(parseTags('<b>hi</b>')).toHaveProperty('error'))
  it('reads ticked boxes only', () => expect(ticked('- [X] Code\n- [ ] Art\n- [x] Sound')).toEqual(['Code', 'Sound']))
  it('puts tags and help on a new listing, and keeps them on re-verify', () => {
    const s = readSubmission(BODY + HELP)
    if (!s.ok) throw new Error('bad fixture')
    const l = newListing(s.value, { ...check, license: 'MIT', contributing: 'CONTRIBUTING.md' }, approval, new Set())
    expect(l).toMatchObject({ tags: ['puzzle', 'pixel-art', 'music'], help: { kinds: ['art', 'sound'] }, license: 'MIT', contributing: 'CONTRIBUTING.md' })
    const again = reverified(l, { ...check, commit: 'e'.repeat(40) }, approval)
    expect(again.help).toEqual(l.help)
    expect(again.license).toBeUndefined()
  })
})

describe('details requests', () => {
  const listing = (() => {
    const s = readSubmission(BODY + HELP)
    if (!s.ok) throw new Error('bad fixture')
    return newListing(s.value, check, approval, new Set())
  })()
  const details = (extra: string) => `### Listing id\n\nstar-garden\n\n### Tags\n\ncozy\n\n### Looking for help\n\n${extra}\n\n### What help you need\n\nTesters on phones.`

  it('is told apart from verify and new-listing forms', () => {
    expect(isDetailsForm(details('- [X] Testing'))).toBe(true)
    expect(isDetailsForm('### Listing id\n\nstar-garden\n\n### What changed\n\nStuff')).toBe(false)
    expect(isDetailsForm(BODY + HELP)).toBe(false)
  })
  it('replaces tags and help', () => {
    const d = readDetails(details('- [X] Testing'))
    if (!d.ok) throw new Error(d.errors.join())
    expect(withDetails(listing, d.value)).toMatchObject({ tags: ['cozy'], help: { kinds: ['testing'], note: 'Testers on phones.' }, verifiedCommit: SHA })
  })
  it('stops looking for help when no box is ticked', () => {
    const d = readDetails(details('- [ ] Testing'))
    if (!d.ok) throw new Error(d.errors.join())
    expect(withDetails(listing, d.value)).not.toHaveProperty('help')
  })
  it('takes a plain /approve, and says what changed', () => {
    expect(isPlainApproval('/approve')).toBe(true)
    expect(isPlainApproval('/approved')).toBe(false)
    expect(commitMessage(listing, 'details')).toBe("Update star-garden's tags and help")
    expect(publishedMessage(listing, 'details', '')).toContain('Looking for help with art, sound:')
  })
})

it('the details form uses the labels the scripts read', () => {
  const text = readFileSync(join(import.meta.dirname, '..', '.github', 'ISSUE_TEMPLATE', 'details.yml'), 'utf8')
  const listingForm = readFileSync(join(import.meta.dirname, '..', '.github', 'ISSUE_TEMPLATE', 'listing.yml'), 'utf8')
  for (const k of ['listing', 'tags', 'helpKinds', 'helpNote'] as const) expect(text).toContain(`label: ${LABELS[k]}`)
  for (const k of ['tags', 'helpKinds', 'helpNote'] as const) expect(listingForm).toContain(`label: ${LABELS[k]}`)
  for (const kind of HELP_KINDS) expect(listingForm.toLowerCase()).toContain(`- label: ${kind}`)
})
