// The vote API contract between the site and server/. The site calls it at /api on its own origin
// (Caddy sends /api to the vote server on the T495; Vite's dev server proxies it the same way).
//
// GET    /api/votes          → VoteSummary for every listing
// POST   /api/votes/:id      → VoteResult (body: { turnstile?: string })
// DELETE /api/votes/:id      → VoteResult (take your vote back)
// POST   /api/plays/:id      → { ok, counted }: someone pressed "Open the app" (once per visitor per day)
// GET    /api/plays/:id      → PlayHistory: opens per day for the last PLAY_DAYS days
//
// A visitor is a random id in an http-only cookie; one vote per visitor per listing, plus a per-address
// limit and an optional Cloudflare Turnstile check. Errors are { error: string } in plain words.
// Nothing here records where a visitor came from or who they are.

export interface VoteSummary {
  /** Listing id → vote count (listings with no votes may be missing). */
  counts: Record<string, number>
  /** Listing ids this visitor has voted for. */
  mine: string[]
  /** Listing id → times opened, all time. */
  plays: Record<string, number>
  /** Listing id → times opened in the last 7 days. */
  playsWeek: Record<string, number>
  /** Listing id → votes cast in the last 7 days. */
  votesWeek: Record<string, number>
}

export interface VoteResult {
  id: string
  count: number
  voted: boolean
}

export const PLAY_DAYS = 30

export interface PlayHistory {
  id: string
  /** Oldest first, one entry per UTC day (YYYY-MM-DD), PLAY_DAYS long, days with none included. */
  days: { day: string; plays: number }[]
}

/** "Trending": what people opened and voted for this week. Votes weigh more than opens. */
export const trendScore = (id: string, s: Pick<VoteSummary, 'playsWeek' | 'votesWeek'>) => (s.playsWeek[id] ?? 0) + 3 * (s.votesWeek[id] ?? 0)
