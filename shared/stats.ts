// What GitHub says about each listed repo, gathered when the site is built (scripts/lib/stats.ts)
// and baked into it. liftoff keeps no counts of its own: a GitHub star is the vote.

export interface RepoStats {
  /** Stars on the repo. */
  stars: number
  /** Stars it got in the last 7 days (TRENDING_DAYS); absent when GitHub's star history didn't answer. */
  starsWeek?: number
  forks: number
  /** ISO date-time of the repo's last push, if GitHub said. */
  pushedAt?: string
}

/** Listing id → its repo's numbers. A listing GitHub didn't answer for is missing. */
export type Stats = Record<string, RepoStats>

export interface StatsFile {
  /** ISO date-time the numbers were gathered. */
  at: string
  repos: Stats
}

export const TRENDING_DAYS = 7
