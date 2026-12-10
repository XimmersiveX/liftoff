// What the page knows about votes, and how it changes. Kept free of React and of the network so it
// can be tested: a vote shows at once, is confirmed by the server's answer, and is taken back if the
// server says no.

import type { VoteResult, VoteSummary } from '../../shared/votes.ts'

export interface VotesState {
  /** loading: asking the server. ready: counts are real. paused: the server didn't answer. */
  status: 'loading' | 'ready' | 'paused'
  counts: Record<string, number>
  /** The counts as they were when the page loaded them: the Popular order uses these, so a card
   *  doesn't jump away from under the visitor's finger when they vote. */
  rankCounts: Record<string, number>
  /** Listing id → times its "Open the app" was pressed, all time, as loaded. */
  plays: Record<string, number>
  /** This week's opens and votes, as loaded: the Trending order uses these, so it holds still too. */
  playsWeek: Record<string, number>
  votesWeek: Record<string, number>
  /** Listing ids this visitor has voted for. */
  mine: string[]
  /** Listing ids with a vote on its way to the server. */
  pending: string[]
  /** Listing id → what went wrong with the last vote there, in the server's words. */
  errors: Record<string, string>
}

export type VotesAction =
  | { type: 'loaded'; summary: VoteSummary }
  | { type: 'unavailable' }
  | { type: 'toggle'; id: string }
  | { type: 'settled'; result: VoteResult }
  | { type: 'failed'; id: string; message: string }
  | { type: 'clear-error'; id: string }

export const INITIAL_VOTES: VotesState = { status: 'loading', counts: {}, rankCounts: {}, plays: {}, playsWeek: {}, votesWeek: {}, mine: [], pending: [], errors: {} }

const without = <T>(list: T[], x: T) => list.filter((y) => y !== x)

function omit(map: Record<string, string>, id: string): Record<string, string> {
  if (!(id in map)) return map
  const next = { ...map }
  delete next[id]
  return next
}

/** Flip this visitor's vote on one listing and move its count by one. */
function flip(s: VotesState, id: string): Pick<VotesState, 'counts' | 'mine'> {
  const voted = s.mine.includes(id)
  const count = Math.max(0, (s.counts[id] ?? 0) + (voted ? -1 : 1))
  return { counts: { ...s.counts, [id]: count }, mine: voted ? without(s.mine, id) : [...s.mine, id] }
}

export function votesReducer(s: VotesState, a: VotesAction): VotesState {
  switch (a.type) {
    case 'loaded': {
      // An older vote server may not send the play counts yet; the page then shows none.
      const { counts, mine, plays = {}, playsWeek = {}, votesWeek = {} } = a.summary as VoteSummary & Partial<Pick<VoteSummary, 'plays' | 'playsWeek' | 'votesWeek'>>
      return { ...s, status: 'ready', counts, rankCounts: counts, plays, playsWeek, votesWeek, mine, pending: [], errors: {} }
    }
    case 'unavailable':
      return { ...s, status: 'paused', pending: [] }
    case 'toggle':
      // One request per listing at a time; a second tap waits for the first answer.
      if (s.status !== 'ready' || s.pending.includes(a.id)) return s
      return { ...s, ...flip(s, a.id), pending: [...s.pending, a.id], errors: omit(s.errors, a.id) }
    case 'settled': {
      const { id, count, voted } = a.result
      const mine = voted ? (s.mine.includes(id) ? s.mine : [...s.mine, id]) : without(s.mine, id)
      return { ...s, counts: { ...s.counts, [id]: count }, mine, pending: without(s.pending, id) }
    }
    case 'failed':
      // Take the optimistic vote back, but only if one was actually shown.
      if (!s.pending.includes(a.id)) return { ...s, errors: { ...s.errors, [a.id]: a.message } }
      return { ...s, ...flip(s, a.id), pending: without(s.pending, a.id), errors: { ...s.errors, [a.id]: a.message } }
    case 'clear-error':
      return { ...s, errors: omit(s.errors, a.id) }
  }
}

/** What to send for a tap, given the state before the tap. */
export const nextVote = (s: VotesState, id: string): 'vote' | 'unvote' => (s.mine.includes(id) ? 'unvote' : 'vote')
