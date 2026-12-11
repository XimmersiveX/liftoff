// Pretend listings and pretend GitHub numbers, for designing with a full shelf. DEV ONLY: main.tsx
// loads this file only on the dev server and only when the address has ?fixtures, so none of it
// reaches the build. Every maker, repo and site here is made up.
//
//   ?fixtures            the real listings plus every pretend one, with pretend stars
//   ?fixtures=3          the real listings plus the first 3 pretend ones (any number)
//   ?fixtures=empty      no listings at all
//   ?fixtures=nostats    the pretend listings with no numbers, as when GitHub didn't answer the build
//
// "Rate Limit Lab" never has numbers, to see a listing without them. This week's stars, forks and the
// last push are made up from each listing's stars, the same every time.

import { validateListing, type Listing } from '../../shared/listing.ts'
import type { RepoStats, StatsFile } from '../../shared/stats.ts'
import { hashOf } from '../lib/format.ts'
import { NO_STATS } from '../lib/useStats.ts'
import stars from '../../fixtures/stars.json'

const files = import.meta.glob<Listing>('../../fixtures/listings/*.json', { eager: true, import: 'default' })

const LOCAL_PREVIEW = '/fixtures/previews/'

/** The pretend listings, with their dates moved so the newest was listed a few hours ago. */
export function fixtureListings(now = Date.now()): Listing[] {
  const valid = Object.entries(files).flatMap(([path, l]) => {
    // Previews here are local drawings, which a real listing may not have; check the rest as usual.
    const local = typeof l.preview === 'string' && l.preview.startsWith(LOCAL_PREVIEW)
    const errs = validateListing(local ? { ...l, preview: undefined } : l)
    if (errs.length) {
      console.warn(`liftoff fixtures: skipped ${path}: ${errs.join('; ')}`)
      return []
    }
    return [l]
  })
  if (!valid.length) return []
  const newest = Math.max(...valid.map((l) => Date.parse(l.listedAt)))
  const shift = now - 5 * 3_600_000 - newest
  const move = (iso: string) => new Date(Date.parse(iso) + shift).toISOString()
  return valid
    .map((l) => ({ ...l, listedAt: move(l.listedAt), verifiedAt: move(l.verifiedAt), ...(l.checkedAt ? { checkedAt: move(l.checkedAt) } : {}) }))
    .sort((a, b) => Date.parse(b.listedAt) - Date.parse(a.listedAt))
}

const NO_NUMBERS = 'rate-limit-lab'

/** How much of a repo's stars came this week: a few are having a moment. */
const WEEK_SHARE = [0.01, 0.03, 0.08, 0.3]

/** Pretend GitHub numbers for a repo with this many stars. */
export function fakeStats(id: string, all: number, now = Date.now()): RepoStats {
  const h = hashOf(id)
  return { stars: all, starsWeek: Math.round(all * WEEK_SHARE[h % WEEK_SHARE.length]), forks: Math.floor(all / (6 + (h % 9))), pushedAt: new Date(now - (h % 40) * 86_400_000 - 3_600_000).toISOString() }
}

export interface FixtureSetup {
  listings: Listing[]
  stats: StatsFile
}

/** What `?fixtures=<mode>` asks for, given the real listings and the real numbers. */
export function fixtureSetup(mode: string, real: Listing[], realStats: StatsFile, now = Date.now()): FixtureSetup {
  const fake = fixtureListings(now)
  const taken = new Set(real.map((l) => l.id))
  const extra = fake.filter((l) => !taken.has(l.id))
  const repos: StatsFile['repos'] = { ...realStats.repos }
  for (const [id, n] of Object.entries(stars as Record<string, number>)) if (id !== NO_NUMBERS && !taken.has(id)) repos[id] = fakeStats(id, n, now)
  const stats: StatsFile = { at: new Date(now - 2 * 3_600_000).toISOString(), repos }
  if (mode === 'empty') return { listings: [], stats }
  if (mode === 'nostats') return { listings: [...real, ...extra], stats: NO_STATS }
  if (/^\d+$/.test(mode)) return { listings: [...real, ...extra.slice(0, Number(mode))], stats }
  return { listings: [...real, ...extra], stats }
}
