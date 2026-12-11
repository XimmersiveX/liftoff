// Gathers each listed repo's stars, stars this week, forks and last push from GitHub's API, for the
// site build. Run every few hours by the Pages workflow; nothing is stored anywhere else.

import type { Listing } from '../../shared/listing.ts'
import { TRENDING_DAYS, type RepoStats, type Stats } from '../../shared/stats.ts'
import { gh, pool } from './check.ts'

export interface StatsOptions {
  fetch?: typeof fetch
  token?: string
  now?: Date
}

const DAY = 86_400_000

type RepoMeta = { stargazers_count: number; forks_count: number; pushed_at?: string }
/** One week of GitHub's star history: `week` is its first day (Sunday, UTC) in Unix seconds. */
type Week = { week: number; total: number; days: number[] }

/**
 * How many stars a repo got in the last `days` days, today (UTC) included. GitHub stopped listing who
 * starred a repo (2026-06-30); its star history endpoint (2026-09-04) gives stars per day, grouped by
 * week, without names. Undefined when GitHub didn't answer.
 */
export async function starsIn(repo: string, days: number, opts: StatsOptions = {}): Promise<number | undefined> {
  let weeks: Week[] | null
  try {
    weeks = (await gh<Week[]>(opts.fetch ?? fetch, opts.token, `/repos/${repo}/stargazers/history`, { 'X-GitHub-Api-Version': '2026-03-10' })).body
  } catch {
    return undefined
  }
  if (!Array.isArray(weeks)) return undefined
  const now = (opts.now ?? new Date()).getTime()
  const first = Math.floor(now / DAY) * DAY - (days - 1) * DAY
  let count = 0
  for (const w of weeks) {
    w.days.forEach((n, i) => {
      const day = w.week * 1000 + i * DAY
      if (day >= first && day <= now) count += n
    })
  }
  return count
}

/** One repo's numbers, or undefined when GitHub couldn't be asked about it. */
export async function repoStats(repo: string, opts: StatsOptions = {}): Promise<RepoStats | undefined> {
  try {
    // Both at once: the week is thrown away if the repo turns out to have no stars.
    const [meta, week] = await Promise.all([gh<RepoMeta>(opts.fetch ?? fetch, opts.token, `/repos/${repo}`), starsIn(repo, TRENDING_DAYS, opts)])
    if (!meta.body) return undefined
    const out: RepoStats = { stars: meta.body.stargazers_count, forks: meta.body.forks_count }
    if (meta.body.stargazers_count === 0) out.starsWeek = 0
    else if (week !== undefined) out.starsWeek = week
    if (meta.body.pushed_at) out.pushedAt = meta.body.pushed_at
    return out
  } catch {
    return undefined
  }
}

/** Every listing's numbers, keyed by listing id; a repo GitHub didn't answer for is left out. */
export async function collectStats(listings: Listing[], opts: StatsOptions = {}): Promise<Stats> {
  const out: Stats = {}
  await pool(listings, 4, async (l) => {
    const s = await repoStats(l.repo, opts)
    if (s) out[l.id] = s
  })
  return out
}
