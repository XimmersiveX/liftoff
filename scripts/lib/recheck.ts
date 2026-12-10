// The nightly re-check of one listing: has the repo moved on since the review, does the site answer,
// and how many issues ask for help? A listing file is only rewritten when one of those changed.

import { ISSUE_COUNT_CAP, nowIso, type Listing } from '../../shared/listing.ts'
import { fetchSite, gh, spdxOf } from './check.ts'

export interface RecheckOptions {
  fetch?: typeof fetch
  token?: string
  now?: Date
}


type RepoMeta = { has_issues: boolean; has_discussions?: boolean; license: { spdx_id: string } | null }

/** Open issues (not pull requests) with this label, up to ISSUE_COUNT_CAP; undefined when GitHub didn't say. */
async function labelled(f: typeof fetch, token: string | undefined, repo: string, label: string): Promise<number | undefined> {
  const res = await gh<{ pull_request?: unknown }[]>(f, token, `/repos/${repo}/issues?state=open&per_page=${ISSUE_COUNT_CAP}&labels=${encodeURIComponent(label)}`)
  return res.body ? res.body.filter((i) => !i.pull_request).length : undefined
}

/** What the re-check looks at, so "did anything change" is one comparison. */
const WATCHED = ['latestCommit', 'siteUp', 'helpIssues', 'firstIssues', 'hasIssues', 'hasDiscussions', 'license'] as const

/**
 * The listing with what changed, or null when nothing changed or GitHub couldn't be asked (a bad
 * moment at GitHub says nothing about the listing).
 */
export async function recheckListing(l: Listing, opts: RecheckOptions = {}): Promise<Listing | null> {
  const f = opts.fetch ?? fetch
  const next: Listing = { ...l }
  try {
    const head = await gh<{ sha: string }>(f, opts.token, `/repos/${l.repo}/commits/HEAD`)
    if (!head.body && head.status !== 404) return null
    if (!head.body) {
      // 404: the repo went private or was deleted; its source is no longer public, so it counts as down.
      next.siteUp = false
    } else {
      next.latestCommit = head.body.sha
      const [site, meta, help, first] = await Promise.all([
        fetchSite(f, l.url),
        gh<RepoMeta>(f, opts.token, `/repos/${l.repo}`),
        labelled(f, opts.token, l.repo, 'help wanted'),
        labelled(f, opts.token, l.repo, 'good first issue'),
      ])
      next.siteUp = site.ok
      if (meta.body) {
        next.hasIssues = meta.body.has_issues
        next.hasDiscussions = meta.body.has_discussions ?? false
        // The licence as GitHub reads it today, so one added after the review shows up.
        const spdx = spdxOf(meta.body)
        if (spdx) next.license = spdx
        else delete next.license
      }
      // Counts only mean something on a repo that takes issues.
      if (next.hasIssues !== false) {
        if (help !== undefined) next.helpIssues = help
        if (first !== undefined) next.firstIssues = first
      } else {
        delete next.helpIssues
        delete next.firstIssues
      }
    }
  } catch {
    return null
  }
  const before = { ...l, siteUp: l.siteUp ?? true }
  if (WATCHED.every((k) => next[k] === before[k])) return null
  return { ...next, checkedAt: nowIso(opts.now) }
}
