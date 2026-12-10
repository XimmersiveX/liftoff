// Talks to the vote server (contract in shared/votes.ts). Voting is a nice-to-have: if the server is
// down, the showcase still works and the vote buttons say voting is paused.

import type { PlayHistory, VoteResult, VoteSummary } from '../../shared/votes.ts'

export class VoteError extends Error {}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, { credentials: 'same-origin', ...init })
  } catch {
    throw new VoteError('Voting is paused right now. Try again later.')
  }
  const body = (await res.json().catch(() => null)) as (T & { error?: string }) | null
  if (!res.ok || !body) throw new VoteError(body?.error ?? 'Voting is paused right now. Try again later.')
  return body
}

export const getVotes = () => call<VoteSummary>('/votes')

/** `turnstile` is the token from the Cloudflare Turnstile widget, when the server asks for one. */
export const vote = (id: string, turnstile?: string) =>
  call<VoteResult>(`/votes/${encodeURIComponent(id)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ turnstile }),
  })

export const unvote = (id: string) => call<VoteResult>(`/votes/${encodeURIComponent(id)}`, { method: 'DELETE' })

/**
 * Someone pressed "Open the app". Fire and forget: sendBeacon survives the page going away, and a
 * paused vote server just means the open isn't counted.
 */
export function play(id: string): void {
  const url = `/api/plays/${encodeURIComponent(id)}`
  try {
    if (navigator.sendBeacon?.(url)) return
  } catch {
    // fall through to fetch
  }
  void fetch(url, { method: 'POST', credentials: 'same-origin', keepalive: true }).catch(() => {})
}

/** Opens per day for one listing, for its page. */
export const getPlays = (id: string) => call<PlayHistory>(`/plays/${encodeURIComponent(id)}`)
