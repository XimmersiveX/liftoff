// Votes for the whole page: one fetch on load, then a tap votes at once and the server confirms.
// If the vote server can't be reached the showcase carries on and the buttons say voting is paused.

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import type { PlayHistory, VoteResult, VoteSummary } from '../../shared/votes.ts'
import { INITIAL_VOTES, nextVote, votesReducer, type VotesState } from './voteState.ts'
import { VoteError, getPlays, getVotes, play, unvote, vote } from './votes.ts'

/** The calls the page makes. The dev fixtures swap in a pretend one. */
export interface VoteApi {
  getVotes(): Promise<VoteSummary>
  vote(id: string): Promise<VoteResult>
  unvote(id: string): Promise<VoteResult>
  /** Someone pressed "Open the app". Never waits, never fails. */
  play(id: string): void
  getPlays(id: string): Promise<PlayHistory>
}

export const REAL_VOTES: VoteApi = { getVotes, vote: (id) => vote(id), unvote, play, getPlays }

interface Votes {
  state: VotesState
  /** Vote for a listing, or take the vote back. */
  toggle(id: string): void
  clearError(id: string): void
  api: Pick<VoteApi, 'play' | 'getPlays'>
}

const VotesContext = createContext<Votes>({ state: INITIAL_VOTES, toggle: () => {}, clearError: () => {}, api: { play: () => {}, getPlays: () => Promise.reject(new VoteError('No vote server.')) } })

export function VotesProvider({ api, children }: { api: VoteApi; children: ReactNode }) {
  const [state, dispatch] = useReducer(votesReducer, INITIAL_VOTES)
  const latest = useRef(state)
  useEffect(() => {
    latest.current = state
  }, [state])

  useEffect(() => {
    let gone = false
    const load = () =>
      api.getVotes().then(
        (summary) => !gone && dispatch({ type: 'loaded', summary }),
        () => !gone && dispatch({ type: 'unavailable' }),
      )
    void load()
    // Paused isn't forever: ask again when the visitor comes back to the tab.
    const again = () => {
      if (document.visibilityState === 'visible' && latest.current.status === 'paused') void load()
    }
    document.addEventListener('visibilitychange', again)
    return () => {
      gone = true
      document.removeEventListener('visibilitychange', again)
    }
  }, [api])

  const toggle = useCallback(
    (id: string) => {
      const s = latest.current
      if (s.status !== 'ready' || s.pending.includes(id)) return
      const call = nextVote(s, id) === 'vote' ? api.vote(id) : api.unvote(id)
      dispatch({ type: 'toggle', id })
      call.then(
        (result) => dispatch({ type: 'settled', result }),
        (e: unknown) => dispatch({ type: 'failed', id, message: e instanceof VoteError ? e.message : "That vote didn't go through. Try again in a minute." }),
      )
    },
    [api],
  )

  const clearError = useCallback((id: string) => dispatch({ type: 'clear-error', id }), [])
  const value = useMemo(() => ({ state, toggle, clearError, api }), [state, toggle, clearError, api])
  return <VotesContext value={value}>{children}</VotesContext>
}

export const useVotes = () => useContext(VotesContext)

/**
 * One listing's opens per day, for its page. Null while loading and when the server can't say:
 * the chart is a nice-to-have and simply isn't drawn then.
 */
export function usePlayHistory(id: string): PlayHistory | null {
  const { api } = useContext(VotesContext)
  const [got, setGot] = useState<PlayHistory | null>(null)
  useEffect(() => {
    let gone = false
    api.getPlays(id).then(
      (h) => !gone && setGot(h),
      () => {},
    )
    return () => {
      gone = true
    }
  }, [api, id])
  return got?.id === id ? got : null
}
