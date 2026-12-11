// The listing contract, shared by the site and the GitHub Action scripts.
// A listing is one JSON file in listings/<id>.json, written by the publish script after a person
// approved it. It is pinned to the commit that was reviewed.

export const CATEGORIES = ['game', 'tool', 'toy', 'other'] as const
export type Category = (typeof CATEGORIES)[number]

/** Kinds of help a maker can ask for. */
export const HELP_KINDS = ['code', 'art', 'sound', 'testing', 'design', 'writing'] as const
export type HelpKind = (typeof HELP_KINDS)[number]

/** A maker looking for people to build with. Absent when they aren't. */
export interface Help {
  kinds: HelpKind[]
  /** What they need, in their words (reviewed like the rest of the listing). */
  note: string
}

export interface Listing {
  /** Lowercase slug, also the file name and the key for its GitHub numbers. */
  id: string
  name: string
  /** One line, in the maker's words. */
  tagline: string
  /** A short paragraph, in the maker's words. */
  description: string
  category: Category
  /** The live site, on *.github.io or *.pages.dev. */
  url: string
  /** "owner/name" of the public GitHub repo. */
  repo: string
  /** GitHub login of the person who submitted it. */
  maker: string
  /** Full SHA of the commit that was reviewed. */
  verifiedCommit: string
  /** ISO date-time of the review. */
  verifiedAt: string
  /** ISO date-time it was first listed. */
  listedAt: string
  /** The reviewer's note: what was looked at and why it's fine. */
  review: string
  /** Image URL pinned to verifiedCommit (raw.githubusercontent.com), if the repo has one. */
  preview?: string
  /** Number of the GitHub issue it came through. */
  issue?: number
  /** Up to 5 lowercase tags ("puzzle", "pixel-art", "music"), for finding similar projects. */
  tags?: string[]
  /** Set when the maker is looking for help or contributors. */
  help?: Help
  /** SPDX id of the repo's licence as GitHub reads it ("MIT"), if it has one. */
  license?: string
  /** Path of the repo's contributing guide at verifiedCommit, if it has one. */
  contributing?: string
  // Written by the nightly re-check (only when something changes):
  /** Newest commit on the default branch when last checked. */
  latestCommit?: string
  /** ISO date-time the re-check last changed latestCommit or siteUp. */
  checkedAt?: string
  /** The live URL answered at the last re-check. */
  siteUp?: boolean
  /** Open issues labelled "help wanted" at the last re-check. */
  helpIssues?: number
  /** Open issues labelled "good first issue" at the last re-check. */
  firstIssues?: number
  /** Whether the repo takes issues and has Discussions turned on (where "let's build it together" goes). */
  hasIssues?: boolean
  hasDiscussions?: boolean
}

/**
 * verified: the repo's newest commit is the one we reviewed.
 * update-unverified: the maker pushed since; the live site may differ from what was reviewed.
 * down: the live URL didn't answer at the last re-check.
 */
export type ListingStatus = 'verified' | 'update-unverified' | 'down'

export function listingStatus(l: Listing): ListingStatus {
  if (l.siteUp === false) return 'down'
  if (l.latestCommit && l.latestCommit !== l.verifiedCommit) return 'update-unverified'
  return 'verified'
}

/** Longest allowed text per field, also checked when a submission comes in. */
export const LIMITS = { name: 60, tagline: 120, description: 600, review: 1200, helpNote: 280 } as const

/** A tag: lowercase letters, digits and dashes. At most MAX_TAGS per listing. */
export const TAG = /^[a-z0-9](?:[a-z0-9-]{0,22}[a-z0-9])?$/
export const MAX_TAGS = 5

/** The re-check counts issues up to this many (one page); the site shows it as "100+". */
export const ISSUE_COUNT_CAP = 100

/** An ISO date-time to the second, as listing files store them. */
export const nowIso = (d = new Date()) => d.toISOString().replace(/\.\d+Z$/, 'Z')

/** What a listing id looks like (it's also the last part of the listing's address). */
export const ID = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/
const SHA = /^[0-9a-f]{40}$/
const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/

/** Live sites we accept: a user/org GitHub Pages site (or a project path under it), or Cloudflare Pages. */
export function allowedHost(rawUrl: string): { ok: true; kind: 'github-pages' | 'cloudflare-pages' } | { ok: false; reason: string } {
  let u: URL
  try {
    u = new URL(rawUrl)
  } catch {
    return { ok: false, reason: "That isn't a full web address (it should start with https://)." }
  }
  if (u.protocol !== 'https:') return { ok: false, reason: 'The address must start with https://.' }
  if (u.username || u.password || u.port) return { ok: false, reason: 'The address has a user name, password or port in it.' }
  const host = u.hostname.toLowerCase()
  if (/^[a-z0-9-]+\.github\.io$/.test(host)) return { ok: true, kind: 'github-pages' }
  if (/^([a-z0-9-]+\.)?[a-z0-9-]+\.pages\.dev$/.test(host)) return { ok: true, kind: 'cloudflare-pages' }
  return { ok: false, reason: 'The site must be on GitHub Pages (something.github.io) or Cloudflare Pages (something.pages.dev).' }
}

/** Does a github.io address belong to this repo's owner? (A Pages site can only come from its owner's repos.) */
export function pagesOwnerMatches(rawUrl: string, repo: string): boolean {
  const host = new URL(rawUrl).hostname.toLowerCase()
  if (!host.endsWith('.github.io')) return true
  return host.slice(0, -'.github.io'.length) === repo.split('/')[0].toLowerCase()
}

/** Problems with a listing file, in plain words; empty when it's valid. */
export function validateListing(x: unknown): string[] {
  const errs: string[] = []
  if (!x || typeof x !== 'object') return ['not an object']
  const l = x as Record<string, unknown>
  const str = (k: string, max: number, required = true) => {
    const v = l[k]
    if (v === undefined && !required) return
    if (typeof v !== 'string' || !v.trim()) errs.push(`${k} is missing`)
    else if (v.length > max) errs.push(`${k} is longer than ${max} characters`)
  }
  str('id', 40)
  str('name', LIMITS.name)
  str('tagline', LIMITS.tagline)
  str('description', LIMITS.description)
  str('url', 200)
  str('repo', 140)
  str('maker', 39)
  str('review', LIMITS.review)
  str('verifiedAt', 30)
  str('listedAt', 30)
  str('preview', 300, false)
  if (typeof l.id === 'string' && !ID.test(l.id)) errs.push('id must be lowercase letters, digits and dashes')
  if (!CATEGORIES.includes(l.category as Category)) errs.push(`category must be one of ${CATEGORIES.join(', ')}`)
  if (typeof l.verifiedCommit !== 'string' || !SHA.test(l.verifiedCommit)) errs.push('verifiedCommit must be a full commit SHA')
  if (l.latestCommit !== undefined && (typeof l.latestCommit !== 'string' || !SHA.test(l.latestCommit))) errs.push('latestCommit must be a full commit SHA')
  if (typeof l.repo === 'string' && !REPO.test(l.repo)) errs.push('repo must look like owner/name')
  if (typeof l.url === 'string') {
    const h = allowedHost(l.url)
    if (!h.ok) errs.push(h.reason)
    else if (typeof l.repo === 'string' && !pagesOwnerMatches(l.url, l.repo)) errs.push("the github.io site doesn't belong to the repo's owner")
  }
  if (typeof l.preview === 'string' && !l.preview.startsWith('https://raw.githubusercontent.com/')) errs.push('preview must be a raw.githubusercontent.com URL')
  if (l.tags !== undefined && (!Array.isArray(l.tags) || l.tags.length > MAX_TAGS || !l.tags.every((t) => typeof t === 'string' && TAG.test(t)))) {
    errs.push(`tags must be up to ${MAX_TAGS} lowercase words (letters, digits, dashes)`)
  }
  if (l.help !== undefined) {
    const h = l.help as Partial<Help> | null
    if (!h || !Array.isArray(h.kinds) || !h.kinds.length || !h.kinds.every((k) => HELP_KINDS.includes(k))) errs.push(`help.kinds must be some of ${HELP_KINDS.join(', ')}`)
    if (!h || typeof h.note !== 'string' || !h.note.trim()) errs.push('help.note is missing')
    else if (h.note.length > LIMITS.helpNote) errs.push(`help.note is longer than ${LIMITS.helpNote} characters`)
  }
  str('license', 60, false)
  str('contributing', 200, false)
  for (const k of ['helpIssues', 'firstIssues']) {
    if (l[k] !== undefined && !(Number.isInteger(l[k]) && (l[k] as number) >= 0)) errs.push(`${k} must be a whole number`)
  }
  for (const k of ['verifiedAt', 'listedAt', 'checkedAt']) {
    if (typeof l[k] === 'string' && Number.isNaN(Date.parse(l[k] as string))) errs.push(`${k} is not a date`)
  }
  return errs
}
