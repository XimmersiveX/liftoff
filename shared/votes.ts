// The vote API contract between the site and server/. The site calls it at /api on its own origin
// (Caddy sends /api to the vote server on the T495; Vite's dev server proxies it the same way).
//
// GET    /api/votes          → VoteSummary for every listing
// POST   /api/votes/:id      → VoteResult (body: { turnstile?: string })
// DELETE /api/votes/:id      → VoteResult (take your vote back)
//
// A visitor is a random id in an http-only cookie; one vote per visitor per listing, plus a per-address
// limit and an optional Cloudflare Turnstile check. Errors are { error: string } in plain words.

export interface VoteSummary {
  /** Listing id → vote count (listings with no votes may be missing). */
  counts: Record<string, number>
  /** Listing ids this visitor has voted for. */
  mine: string[]
}

export interface VoteResult {
  id: string
  count: number
  voted: boolean
}
