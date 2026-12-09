// The nightly re-check of one listing: has the repo moved on since the review, and does the site answer?

import { nowIso, type Listing } from '../../shared/listing.ts'
import { fetchSite, gh } from './check.ts'

export interface RecheckOptions {
  fetch?: typeof fetch
  token?: string
  now?: Date
}

/**
 * The listing with its new latestCommit / siteUp, or null when nothing changed or GitHub couldn't be
 * asked (a bad moment at GitHub says nothing about the listing).
 */
export async function recheckListing(l: Listing, opts: RecheckOptions = {}): Promise<Listing | null> {
  const f = opts.fetch ?? fetch
  let res: Awaited<ReturnType<typeof gh<{ sha: string }>>>
  try {
    res = await gh<{ sha: string }>(f, opts.token, `/repos/${l.repo}/commits/HEAD`)
  } catch {
    return null
  }
  if (!res.body && res.status !== 404) return null
  // 404: the repo went private or was deleted; its source is no longer public, so it counts as down.
  const latestCommit = res.body?.sha ?? l.latestCommit
  const siteUp = res.body ? (await fetchSite(f, l.url)).ok : false
  if (latestCommit === l.latestCommit && siteUp === (l.siteUp ?? true)) return null
  return { ...l, latestCommit, siteUp, checkedAt: nowIso(opts.now) }
}
