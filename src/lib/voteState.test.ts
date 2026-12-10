import { describe, expect, it } from 'vitest'
import { INITIAL_VOTES, nextVote, votesReducer, type VotesState } from './voteState.ts'

const ready: VotesState = votesReducer(INITIAL_VOTES, { type: 'loaded', summary: { counts: { a: 5, b: 1 }, mine: ['b'], plays: { a: 40, b: 9 }, playsWeek: { a: 12 }, votesWeek: { a: 2 } } })

describe('votesReducer', () => {
  it('starts loading and becomes ready with the server’s counts', () => {
    expect(INITIAL_VOTES.status).toBe('loading')
    expect(ready).toMatchObject({ status: 'ready', counts: { a: 5, b: 1 }, mine: ['b'] })
  })

  it('pauses when the server cannot be reached, and ignores taps while paused', () => {
    const paused = votesReducer(INITIAL_VOTES, { type: 'unavailable' })
    expect(paused.status).toBe('paused')
    expect(votesReducer(paused, { type: 'toggle', id: 'a' })).toBe(paused)
  })

  it('shows a vote at once', () => {
    const s = votesReducer(ready, { type: 'toggle', id: 'a' })
    expect(s.counts.a).toBe(6)
    expect(s.mine).toContain('a')
    expect(s.pending).toEqual(['a'])
  })

  it('takes a vote back at once, and never counts below zero', () => {
    const s = votesReducer(ready, { type: 'toggle', id: 'b' })
    expect(s.counts.b).toBe(0)
    expect(s.mine).not.toContain('b')
    const odd = votesReducer({ ...ready, counts: {}, mine: ['c'] }, { type: 'toggle', id: 'c' })
    expect(odd.counts.c).toBe(0)
  })

  it('counts a first vote for a listing the server has not heard of', () => {
    expect(votesReducer(ready, { type: 'toggle', id: 'new' }).counts.new).toBe(1)
  })

  it('ignores a second tap until the first is answered', () => {
    const once = votesReducer(ready, { type: 'toggle', id: 'a' })
    expect(votesReducer(once, { type: 'toggle', id: 'a' })).toBe(once)
  })

  it('takes the server’s answer as the truth', () => {
    const tapped = votesReducer(ready, { type: 'toggle', id: 'a' })
    const s = votesReducer(tapped, { type: 'settled', result: { id: 'a', count: 9, voted: true } })
    expect(s.counts.a).toBe(9)
    expect(s.mine.filter((x) => x === 'a')).toEqual(['a'])
    expect(s.pending).toEqual([])
  })

  it('undoes the vote and keeps the message when the server says no', () => {
    const tapped = votesReducer(ready, { type: 'toggle', id: 'a' })
    const s = votesReducer(tapped, { type: 'failed', id: 'a', message: 'Slow down.' })
    expect(s.counts.a).toBe(5)
    expect(s.mine).not.toContain('a')
    expect(s.pending).toEqual([])
    expect(s.errors.a).toBe('Slow down.')
    expect(votesReducer(s, { type: 'clear-error', id: 'a' }).errors).toEqual({})
  })

  it('clears an old message on the next tap', () => {
    const failed = votesReducer(votesReducer(ready, { type: 'toggle', id: 'a' }), { type: 'failed', id: 'a', message: 'Slow down.' })
    expect(votesReducer(failed, { type: 'toggle', id: 'a' }).errors).toEqual({})
  })
})

describe('nextVote', () => {
  it('votes for what is not voted, and unvotes what is', () => {
    expect(nextVote(ready, 'a')).toBe('vote')
    expect(nextVote(ready, 'b')).toBe('unvote')
  })
})

it('voting leaves the Popular order alone until the next load', () => {
  const s = votesReducer(ready, { type: 'toggle', id: 'b' })
  expect(s.counts.b).toBe(0)
  expect(s.rankCounts).toEqual({ a: 5, b: 1 })
})

describe('opens and this week’s numbers', () => {
  it('are kept as the server sent them', () => {
    expect(ready).toMatchObject({ plays: { a: 40, b: 9 }, playsWeek: { a: 12 }, votesWeek: { a: 2 } })
  })

  it('hold still when the visitor votes, so the Trending order does too', () => {
    const s = votesReducer(votesReducer(ready, { type: 'toggle', id: 'a' }), { type: 'settled', result: { id: 'a', count: 6, voted: true } })
    expect(s.votesWeek).toBe(ready.votesWeek)
    expect(s.playsWeek).toBe(ready.playsWeek)
    expect(s.plays).toBe(ready.plays)
  })

  it('are empty, not missing, when an older server leaves them out', () => {
    const old = { counts: { a: 1 }, mine: [] } as unknown as Parameters<typeof votesReducer>[1] & { type: 'loaded' }
    const s = votesReducer(INITIAL_VOTES, { type: 'loaded', summary: old as never })
    expect(s).toMatchObject({ status: 'ready', plays: {}, playsWeek: {}, votesWeek: {} })
  })
})
