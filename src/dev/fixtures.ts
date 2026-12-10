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
// Voting for "Rate Limit Lab" always fails, to see an error; its opens-per-day chart never loads
// either. Opens and this week's numbers are made up from each listing's votes, the same every time.

import { validateListing, type Listing } from '../../shared/listing.ts'
import { PLAY_DAYS, type PlayHistory, type VoteResult, type VoteSummary } from '../../shared/votes.ts'
import { hashOf } from '../lib/format.ts'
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

/** How much of a listing's all-time numbers happened this week: a few are having a moment. */
const WEEK_SHARE = [0.03, 0.07, 0.16, 0.45]

/** Pretend opens for a listing with this many votes: roughly eight opens a vote. */
export function fakePlays(id: string, votes: number): { plays: number; playsWeek: number; votesWeek: number } {
  const h = hashOf(id)
  const share = WEEK_SHARE[h % WEEK_SHARE.length]
  const plays = votes === 0 ? 0 : votes * (5 + (h % 7)) + (h % 40)
  return { plays, playsWeek: Math.round(plays * share), votesWeek: Math.round(votes * share) }
}

/** Pretend opens per day, ending today: a steady trickle with noise, and this week's share on top. */
export function fakeHistory(id: string, votes: number, now = Date.now()): PlayHistory {
  const { plays, playsWeek } = fakePlays(id, votes)
  const before = Math.min(plays - playsWeek, playsWeek * 3) / (PLAY_DAYS - 7)
  const days = Array.from({ length: PLAY_DAYS }, (_, i) => {
    const ago = PLAY_DAYS - 1 - i
    const noise = 0.4 + (hashOf(`${id}:${i}`) % 120) / 100
    return { day: new Date(now - ago * 86_400_000).toISOString().slice(0, 10), plays: Math.round((ago < 7 ? playsWeek / 7 : before) * noise) }
  })
  return { id, days }
}

/** A vote server that lives in this tab's memory and forgets everything on reload. */
export function fakeVotes(delay = 120): VoteApi {
  const tally: Record<string, number> = { ...counts }
  const mine = new Set<string>(['tidepool'])
  const opened = new Set<string>()
  const result = (id: string): VoteResult => ({ id, count: tally[id] ?? 0, voted: mine.has(id) })
  return {
    async getVotes(): Promise<VoteSummary> {
      await wait(delay)
      const summary: VoteSummary = { counts: { ...tally }, mine: [...mine], plays: {}, playsWeek: {}, votesWeek: {} }
      for (const [id, votes] of Object.entries(tally)) {
        const fake = fakePlays(id, votes)
        summary.plays[id] = fake.plays + (opened.has(id) ? 1 : 0)
        summary.playsWeek[id] = fake.playsWeek + (opened.has(id) ? 1 : 0)
        summary.votesWeek[id] = fake.votesWeek
      }
      return summary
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
    play(id) {
      opened.add(id)
    },
    async getPlays(id) {
      await wait(delay * 2)
      if (id === FAILS) throw new VoteError('Voting is paused right now. Try again later.')
      return fakeHistory(id, tally[id] ?? 0)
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
