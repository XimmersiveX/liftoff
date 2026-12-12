// How listing facts are worded on the page: commits, dates, counts, hosts.

import { allowedHost, type Category, type HelpKind, type Listing, ISSUE_COUNT_CAP } from '../../shared/listing.ts'

const DAY = 86_400_000

/** The short form of a commit, as GitHub shows it. */
export const shortSha = (sha: string) => sha.slice(0, 7)

const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/** "9 December 2026". Dates are read in UTC so a listing says the same day to everyone. */
export function formatDate(iso: string): string {
  const t = Date.parse(iso)
  return Number.isNaN(t) ? 'an unknown date' : DATE.format(t)
}

/** "today", "yesterday", "5 days ago", "3 weeks ago", then the date itself. */
export function formatAgo(iso: string, now = Date.now()): string {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return 'an unknown date'
  const days = Math.floor((now - t) / DAY)
  if (days < 1) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 14) return `${days} days ago`
  if (days < 56) return `${Math.floor(days / 7)} weeks ago`
  return `on ${formatDate(iso)}`
}

/** 0 to 999 as they are, then "1.2k", "14k", "1.2m". Never rounds a count up past what it is. */
export function formatCount(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '0'
  if (n < 1000) return String(Math.floor(n))
  const short = (v: number, unit: string) => `${v < 10 ? Math.floor(v * 10) / 10 : Math.floor(v)}${unit}`.replace('.0', '')
  return n < 1_000_000 ? short(n / 1000, 'k') : short(n / 1_000_000, 'm')
}

/** "1 star", "1.2k stars": a repo's GitHub stars, which are liftoff's votes. */
export const starWord = (n: number) => `${formatCount(n)} ${n === 1 ? 'star' : 'stars'}`

/** "1 app", "16 apps". */
export const appWord = (n: number) => `${formatCount(n)} ${n === 1 ? 'app' : 'apps'}`

/** "1 fork", "128 forks". */
export const forkWord = (n: number) => `${formatCount(n)} ${n === 1 ? 'fork' : 'forks'}`

/** The re-check stops counting a repo's labelled issues at this many. */

/** "3", or "100+" once the re-check stopped counting. */
export const issueCount = (n: number) => (n >= ISSUE_COUNT_CAP ? `${ISSUE_COUNT_CAP}+` : String(Math.max(0, Math.floor(n))))

/** "code", "art and sound", "code, art and testing": the kinds of help a maker asked for. */
export function helpKinds(kinds: readonly HelpKind[]): string {
  if (kinds.length < 3) return kinds.join(' and ')
  return `${kinds.slice(0, -1).join(', ')} and ${kinds[kinds.length - 1]}`
}

/** A repo's licence as GitHub reads it, or plain words when it found none it knows. */
export function licenceName(spdx: string | undefined): string {
  if (!spdx) return 'None found in the repo'
  return spdx === 'NOASSERTION' ? 'One GitHub doesn’t recognise' : spdx
}

/** The live address as a person would read it aloud: no scheme, no trailing slash. */
export function siteLabel(url: string): string {
  try {
    const u = new URL(url)
    return (u.hostname + u.pathname).replace(/\/+$/, '')
  } catch {
    return url
  }
}

/** Where the live site is hosted, in words. */
export function hostName(url: string): string {
  const h = allowedHost(url)
  if (!h.ok) return 'another host'
  return h.kind === 'github-pages' ? 'GitHub Pages' : 'Cloudflare Pages'
}

const CATEGORY_ONE: Record<Category, string> = { game: 'A game', tool: 'A tool', toy: 'A toy', other: 'Made' }
const CATEGORY_MANY: Record<Category, string> = { game: 'Games', tool: 'Tools', toy: 'Toys', other: 'Other' }

/** "A game by example-maker" ("Made by …" for the catch-all category). */
export const byline = (l: Pick<Listing, 'category' | 'maker'>) => `${CATEGORY_ONE[l.category]} by ${l.maker}`
export const bylineLead = (c: Category) => `${CATEGORY_ONE[c]} by`
export const categoryPlural = (c: Category) => CATEGORY_MANY[c]

/** What the empty shelf says, for the filters that emptied it. */
export function emptyShelf(f: { category: Category | 'all'; help: boolean; tags: readonly string[]; q: string }): string {
  const kind = f.category === 'all' ? 'apps' : f.category === 'other' ? 'other apps' : CATEGORY_MANY[f.category].toLowerCase()
  const tagged = f.tags.length ? ` tagged ${f.tags.map((t) => `“${t}”`).join(' and ')}` : ''
  const q = f.q.trim()
  if (q) return `No ${kind}${tagged} match “${q}”${f.help ? ' and are asking for help' : ''}.`
  if (f.help) return `No ${kind}${tagged} are asking for help right now.`
  if (tagged) return `No ${kind}${tagged} yet.`
  return f.category === 'other' ? 'Nothing else listed yet.' : `No ${kind} listed yet.`
}

/** A small, stable number from a string: picks a paper colour or a torn edge for a listing. */
export function hashOf(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
