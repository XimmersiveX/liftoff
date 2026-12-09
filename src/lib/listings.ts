// Loads the published listings (listings/*.json, bundled at build time) and orders them.
// The site never calls GitHub: everything it shows about a listing is in its file.

import { validateListing, type Listing } from '../../shared/listing.ts'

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
 * "Popular" order: votes count most, but a listing's score fades with age so new things get a turn
 * and the top isn't frozen forever (Snapback dropped off Omarchy's newest-first page within a day).
 */
export function byPopular(listings: Listing[], counts: Record<string, number>, now = Date.now()): Listing[] {
  const score = (l: Listing) => {
    const ageDays = Math.max(0, (now - Date.parse(l.listedAt)) / DAY)
    return ((counts[l.id] ?? 0) + 1) / Math.pow(ageDays / 7 + 1, 1.2)
  }
  return [...listings].sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name))
}

/** Newest first. */
export function byNewest(listings: Listing[]): Listing[] {
  return [...listings].sort((a, b) => Date.parse(b.listedAt) - Date.parse(a.listedAt) || a.name.localeCompare(b.name))
}

/** Listed in the last `days` days, newest first. */
export function justLanded(listings: Listing[], days = 14, now = Date.now()): Listing[] {
  return byNewest(listings.filter((l) => now - Date.parse(l.listedAt) < days * DAY))
}
