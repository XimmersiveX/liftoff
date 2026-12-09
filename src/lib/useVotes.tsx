// Votes for the whole page: one fetch on load, then a tap votes at once and the server confirms.
// If the vote server can't be reached the showcase carries on and the buttons say voting is paused.

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react'
import type { VoteResult, VoteSummary } from '../../shared/votes.ts'
import { INITIAL_VOTES, nextVote, votesReducer, type VotesState } from './voteState.ts'
import { VoteError, getVotes, unvote, vote } from './votes.ts'

/** The three calls the page makes. The dev fixtures swap in a pretend one. */
export interface VoteApi {
  getVotes(): Promise<VoteSummary>
  vote(id: string): Promise<VoteResult>
  unvote(id: string): Promise<VoteResult>
}

export const REAL_VOTES: VoteApi = { getVotes, vote: (id) => vote(id), unvote }

interface Votes {
  state: VotesState
  /** Vote for a listing, or take the vote back. */
  toggle(id: string): void
  clearError(id: string): void
}

const VotesContext = createContext<Votes>({ state: INITIAL_VOTES, toggle: () => {}, clearError: () => {} })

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
  const value = useMemo(() => ({ state, toggle, clearError }), [state, toggle, clearError])
  return <VotesContext value={value}>{children}</VotesContext>
}

export const useVotes = () => useContext(VotesContext)
