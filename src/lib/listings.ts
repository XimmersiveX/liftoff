// Loads the published listings (listings/*.json, bundled at build time) and orders them.
// The site never calls GitHub: what it shows is in the listing's file, plus the stars and forks the
// build asked GitHub for (shared/stats.ts).

import { listingStatus, validateListing, type Help, type Listing } from '../../shared/listing.ts'
import type { Stats } from '../../shared/stats.ts'
import { categoryPlural, hashOf } from './format.ts'
import type { CategoryFilter } from './router.ts'

const files = import.meta.glob<Listing>('../../listings/*.json', { eager: true, import: 'default' })

/** Every valid listing. A broken file is skipped (and logged) rather than taking the page down. */
export const LISTINGS: Listing[] = Object.entries(files).flatMap(([path, l]) => {
  const errs = validateListing(l)
  if (errs.length) {
    console.warn(`liftoff: skipped ${path}: ${errs.join('; ')}`)
    return []
  }
  return [l]
})

const DAY = 86_400_000

/**
 * "Popular" order: GitHub stars count most, but a listing's score fades with its age on liftoff so new
 * things get a turn and the top isn't frozen forever (Snapback dropped off Omarchy's newest-first
 * page within a day).
 */
export function byPopular(listings: Listing[], stats: Stats, now = Date.now()): Listing[] {
  const score = (l: Listing) => {
    const ageDays = Math.max(0, (now - Date.parse(l.listedAt)) / DAY)
    return ((stats[l.id]?.stars ?? 0) + 1) / Math.pow(ageDays / 7 + 1, 1.2)
  }
  return [...listings].sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name))
}

/**
 * "Trending" order: the most GitHub stars gained in the last 7 days. Listings level on that, and all
 * of them when GitHub had nothing to say, fall back to the Popular order.
 */
export function byTrending(listings: Listing[], stats: Stats, now = Date.now()): Listing[] {
  const week = (l: Listing) => stats[l.id]?.starsWeek ?? 0
  // Array.sort is stable, so ties keep their Popular order.
  return byPopular(listings, stats, now).sort((a, b) => week(b) - week(a))
}

/**
 * "Active" order: the repos whose code changed most recently first, as GitHub said when the site was
 * built. Listings GitHub didn't answer for go last, in the Popular order.
 */
export function byActive(listings: Listing[], stats: Stats, now = Date.now()): Listing[] {
  const pushed = (l: Listing) => Date.parse(stats[l.id]?.pushedAt ?? '') || 0
  // Array.sort is stable, so ties keep their Popular order.
  return byPopular(listings, stats, now).sort((a, b) => pushed(b) - pushed(a))
}

/** Newest first. */
export function byNewest(listings: Listing[]): Listing[] {
  return [...listings].sort((a, b) => Date.parse(b.listedAt) - Date.parse(a.listedAt) || a.name.localeCompare(b.name))
}

/** Listed in the last `days` days, newest first. */
export function justLanded(listings: Listing[], days = 14, now = Date.now()): Listing[] {
  return byNewest(listings.filter((l) => now - Date.parse(l.listedAt) < days * DAY))
}

/** Is this listing's maker looking for people to build with? */
export const wantsHelp = <L extends Pick<Listing, 'help'>>(l: L): l is L & { help: Help } => Boolean(l.help?.kinds.length)

export interface ShelfFilter {
  category: CategoryFilter
  help: boolean
  /** Every one of these tags. */
  tags: readonly string[]
  /** The search box: every word must appear somewhere in the listing. */
  q: string
}

/** Lowercase, accents off, anything but letters and digits a space: "Café-Racer" → "cafe racer". */
const fold = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')

/** The words of a search, folded like the text they're looked for in. */
export const searchWords = (q: string): string[] => fold(q).split(' ').filter(Boolean)

/** Everything a search looks through: the words on the listing, its tags, its kind, its maker and repo. */
const searchTexts = new WeakMap<Listing, string>()
function searchText(l: Listing): string {
  let text = searchTexts.get(l)
  if (text === undefined) searchTexts.set(l, (text = joinedText(l)))
  return text
}
const joinedText = (l: Listing) =>
  ` ${fold([l.name, l.tagline, l.description, ...(l.tags ?? []), l.category, l.category === 'other' ? '' : categoryPlural(l.category), l.maker, l.repo, ...(l.help?.kinds ?? []), l.help?.note ?? ''].join(' '))} `

/** The listings a shelf filter leaves: every part that is set must match. */
export function filterListings(listings: Listing[], f: ShelfFilter): Listing[] {
  // A word matches the start of a word in the listing: "puzz" finds "puzzle", "zle" doesn't.
  const starts = searchWords(f.q).map((w) => ` ${w}`)
  return listings.filter((l) => {
    if (f.category !== 'all' && l.category !== f.category) return false
    if (f.help && !wantsHelp(l)) return false
    const tags = l.tags ?? []
    if (!f.tags.every((t) => tags.includes(t))) return false
    if (!starts.length) return true
    const text = searchText(l)
    return starts.every((w) => text.includes(w))
  })
}

/** Every tag in use with how many listings carry it: most used first, then by name. */
export function tagCounts(listings: Listing[]): { tag: string; count: number }[] {
  const n = new Map<string, number>()
  for (const l of listings) for (const t of new Set(l.tags ?? [])) n.set(t, (n.get(t) ?? 0) + 1)
  return [...n].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
}

/** How alike two listings are: a shared tag says more than a shared category. */
export function similarity(a: Listing, b: Listing): number {
  const mine = new Set(a.tags ?? [])
  const shared = [...new Set(b.tags ?? [])].filter((t) => mine.has(t)).length
  return shared * 2 + (a.category === b.category ? 1 : 0)
}

/**
 * Up to `n` listings like this one: the most shared tags first, then the same category, newest
 * first among equals. Never itself, never one whose site is down, never one with nothing in common.
 */
export function similarTo(listing: Listing, all: Listing[], n = 3): Listing[] {
  return all
    .filter((l) => l.id !== listing.id && listingStatus(l) !== 'down')
    .map((l) => ({ l, score: similarity(listing, l) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || Date.parse(b.l.listedAt) - Date.parse(a.l.listedAt) || a.l.name.localeCompare(b.l.name))
    .slice(0, n)
    .map((x) => x.l)
}

/**
 * The makers shown on the home page's "looking for help" board. Stars don't decide it: the order
 * is reshuffled each UTC day, so every maker who asks gets a turn at the front.
 */
export function helpBoard(listings: Listing[], n = 3, now = Date.now()): Listing[] {
  const day = Math.floor(now / DAY)
  const turn = (l: Listing) => hashOf(`${day}:${l.id}`)
  return listings
    .filter((l) => wantsHelp(l) && listingStatus(l) !== 'down')
    .sort((a, b) => turn(a) - turn(b) || a.id.localeCompare(b.id))
    .slice(0, n)
}

/** "Surprise me": any listing whose site was up at the last check (any at all if none was). */
export function pickRandom(listings: Listing[], random: () => number = Math.random): Listing | undefined {
  const up = listings.filter((l) => listingStatus(l) !== 'down')
  const pool = up.length ? up : listings
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))]
}
