// One tap to upvote, one more to take it back. No login. The button has the same footprint whether
// votes are loading, live or paused, so a card never jumps when the answer arrives.

import { useEffect } from 'react'
import { formatCount, voteWord } from '../lib/format.ts'
import { useVotes } from '../lib/useVotes.tsx'
import { IconUp } from './Icons.tsx'

interface Props {
  id: string
  name: string
  /** card: the count beside an arrow. page: the word and the count, large. */
  variant: 'card' | 'page'
}

export function VoteButton({ id, name, variant }: Props) {
  const { state, toggle } = useVotes()
  const cls = `vote vote--${variant}`

  if (state.status === 'loading') {
    return (
      <button type="button" className={cls} disabled aria-busy="true" aria-label={`Loading votes for ${name}`}>
        <IconUp />
        {variant === 'page' && <span>Upvote</span>}
        <span className="vote__wait" />
      </button>
    )
  }

  if (state.status === 'paused') {
    return (
      <button type="button" className={`${cls} vote--paused`} disabled title="The vote counter can't be reached right now. Everything else works.">
        <IconUp />
        <span>{variant === 'page' ? 'Voting paused' : 'Paused'}</span>
      </button>
    )
  }

  const count = state.counts[id] ?? 0
  const voted = state.mine.includes(id)
  return (
    <button
      type="button"
      className={cls}
      aria-pressed={voted}
      aria-label={`${voted ? 'Take back your upvote for' : 'Upvote'} ${name}. ${voteWord(count)} so far.`}
      onClick={() => toggle(id)}
    >
      <IconUp />
      {variant === 'page' && <span>{voted ? 'Upvoted' : 'Upvote'}</span>}
      <span className="vote__count num">{formatCount(count)}</span>
    </button>
  )
}

/** What went wrong with the last vote on this listing, said once and then cleared. */
export function VoteNote({ id }: { id: string }) {
  const { state, clearError } = useVotes()
  const message = state.errors[id]
  useEffect(() => {
    if (!message) return
    const t = setTimeout(() => clearError(id), 8000)
    return () => clearTimeout(t)
  }, [message, id, clearError])
  return (
    <p className="vote-note" role="status">
      {message}
    </p>
  )
}
