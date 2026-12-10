// Pretend listings and a pretend vote server, for designing with a full shelf. DEV ONLY: main.tsx
// loads this file only on the dev server and only when the address has ?fixtures, so none of it
// reaches the build. Every maker, repo and site here is made up.
//
//   ?fixtures          the real listings plus every pretend one, with pretend votes
//   ?fixtures=3        the real listings plus the first 3 pretend ones (any number)
//   ?fixtures=empty    no listings at all
//   ?fixtures=paused   the pretend listings with the real vote API (paused when no server runs)
//   ?fixtures=slow     pretend votes that take four seconds to answer, to see the loading state
//
// Voting for "Rate Limit Lab" always fails, to see an error.

import { validateListing, type Listing } from '../../shared/listing.ts'
import type { VoteResult, VoteSummary } from '../../shared/votes.ts'
import type { VoteApi } from '../lib/useVotes.tsx'
import { VoteError } from '../lib/votes.ts'
import counts from '../../fixtures/votes.json'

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

const FAILS = 'rate-limit-lab'
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** A vote server that lives in this tab's memory and forgets everything on reload. */
export function fakeVotes(delay = 120): VoteApi {
  const tally: Record<string, number> = { ...counts }
  const mine = new Set<string>(['tidepool'])
  const result = (id: string): VoteResult => ({ id, count: tally[id] ?? 0, voted: mine.has(id) })
  return {
    async getVotes(): Promise<VoteSummary> {
      await wait(delay)
      return { counts: { ...tally }, mine: [...mine], plays: {}, playsWeek: {}, votesWeek: {} }
    },
    async vote(id) {
      await wait(Math.min(delay, 400))
      if (id === FAILS) throw new VoteError("You're voting quickly. Wait a minute and try again.")
      if (!mine.has(id)) tally[id] = (tally[id] ?? 0) + 1
      mine.add(id)
      return result(id)
    },
    async unvote(id) {
      await wait(Math.min(delay, 400))
      if (mine.delete(id)) tally[id] = Math.max(0, (tally[id] ?? 0) - 1)
      return result(id)
    },
  }
}

export interface FixtureSetup {
  listings: Listing[]
  /** Undefined means: use the real vote API. */
  votes?: VoteApi
}

/** What `?fixtures=<mode>` asks for, given the real listings. */
export function fixtureSetup(mode: string, real: Listing[], now = Date.now()): FixtureSetup {
  const fake = fixtureListings(now)
  const taken = new Set(real.map((l) => l.id))
  const all = [...real, ...fake.filter((l) => !taken.has(l.id))]
  if (mode === 'empty') return { listings: [], votes: fakeVotes() }
  if (mode === 'paused') return { listings: all }
  if (mode === 'slow') return { listings: all, votes: fakeVotes(4000) }
  if (/^\d+$/.test(mode)) return { listings: [...real, ...fake.filter((l) => !taken.has(l.id)).slice(0, Number(mode))], votes: fakeVotes() }
  return { listings: all, votes: fakeVotes() }
}
