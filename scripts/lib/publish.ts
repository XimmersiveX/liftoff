// Turns an approved submission into a listing file, or moves an existing listing to a newly
// reviewed commit. Pure: the CLI does the reading and writing.

import { LIMITS, validateListing, type Listing } from '../../shared/listing.ts'
import type { CheckResult } from './check.ts'
import { slugify, type Submission } from './issue.ts'

export interface Approval {
  /** The reviewer's note, from their /approve comment. */
  review: string
  /** GitHub login of the person who submitted the issue. */
  maker: string
  issue: number
  /** ISO date-time of the approval. */
  at: string
}

/**
 * "/approve <commit> <note>": the maintainer names the commit they reviewed (7 to 40 hex characters)
 * and says what they looked at. The note may run over several lines.
 */
export function parseApproval(comment: string): { commit: string; review: string } | { error: string } {
  const m = /^\/approve[ \t]+([0-9a-f]{7,40})\b[ \t]*([\s\S]*)$/i.exec(comment.replace(/\r\n/g, '\n').trim())
  if (!m) return { error: 'Approve with the commit you reviewed and a note, like `/approve 0937f6f Looked at the service worker: it caches only its own files.`' }
  const review = m[2].trim()
  if (!review) return { error: 'Add a review note after the commit: what you looked at and why it is fine.' }
  if (review.length > LIMITS.review) return { error: `The review note is ${review.length} characters; the most is ${LIMITS.review}.` }
  return { commit: m[1].toLowerCase(), review }
}

/** A free id for a new listing: the name's slug, with -2, -3... if it's taken. */
export function freeId(name: string, taken: Set<string>): string {
  const base = slugify(name)
  if (!taken.has(base)) return base
  for (let n = 2; ; n++) {
    const id = `${base.slice(0, 37)}-${n}`
    if (!taken.has(id)) return id
  }
}

/** The fields an approval sets, the same for a new listing and a re-verified one. */
function verifiedFields(check: CheckResult, approval: Approval): Partial<Listing> {
  if (check.outcome === 'fail') throw new Error('The check fails at this commit, so it cannot be published.')
  return {
    verifiedCommit: check.commit,
    verifiedAt: approval.at,
    review: approval.review,
    issue: approval.issue,
    latestCommit: check.commit,
    checkedAt: approval.at,
    siteUp: true,
    ...(check.preview ? { preview: check.preview } : {}),
  }
}

export function newListing(sub: Submission, check: CheckResult, approval: Approval, taken: Set<string>): Listing {
  const fields = verifiedFields(check, approval)
  return assertValid({
    id: freeId(sub.name, taken),
    name: sub.name,
    tagline: sub.tagline,
    description: sub.description,
    category: sub.category,
    url: sub.url,
    repo: check.repo,
    maker: approval.maker,
    listedAt: approval.at,
    ...fields,
  } as Listing)
}

/** A verify request: the same listing, now pinned to the newly reviewed commit. */
export function reverified(old: Listing, check: CheckResult, approval: Approval): Listing {
  if (check.repo.toLowerCase() !== old.repo.toLowerCase()) throw new Error(`The check ran on ${check.repo}, but the listing is ${old.repo}.`)
  return assertValid({ ...old, ...verifiedFields(check, approval) })
}

function assertValid(l: Listing): Listing {
  const errs = validateListing(l)
  if (errs.length) throw new Error(`The listing would be invalid: ${errs.join('; ')}`)
  return l
}

export type Kind = 'new' | 'verify'

export function commitMessage(l: Listing, kind: Kind): string {
  return `${kind === 'new' ? 'List' : 'Re-verify'} ${l.id} at ${l.verifiedCommit.slice(0, 7)} (#${l.issue})`
}

/** The comment that tells the maker it's done. */
export function publishedMessage(l: Listing, kind: Kind, siteUrl: string): string {
  const link = siteUrl ? `${siteUrl.replace(/\/+$/, '')}/app/${l.id}` : l.id
  return [
    '<!-- liftoff-publication -->',
    `${kind === 'new' ? 'Published and verified' : 'Updated and verified'}: **${l.name}** ${link}`,
    '',
    `Verified at commit \`${l.verifiedCommit.slice(0, 7)}\` by maintainer review. Verification applies only to that exact commit and is not a security audit.`,
    'It goes live on the site with the next deploy.',
  ].join('\n')
}
