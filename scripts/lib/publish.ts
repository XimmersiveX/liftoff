// Turns an approved submission into a listing file, or moves an existing listing to a newly
// reviewed commit. Pure: the CLI does the reading and writing.

import { LIMITS, validateListing, type Listing } from '../../shared/listing.ts'
import { escapeHtml, type CheckResult } from './check.ts'
import { slugify, type Details, type Submission } from './issue.ts'

/**
 * A request turned down for a reason the bot's reply explains (no note, the check fails at that commit,
 * someone else's listing...). The publish run ends normally after replying, so GitHub doesn't report
 * a failed run and email the maintainer; anything else that goes wrong is a real failure.
 */
export class Refusal extends Error {}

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
  if (check.outcome === 'fail') throw new Refusal('The check fails at this commit, so it cannot be published.')
  return {
    verifiedCommit: check.commit,
    verifiedAt: approval.at,
    review: approval.review,
    issue: approval.issue,
    latestCommit: check.commit,
    checkedAt: approval.at,
    siteUp: true,
    // Read fresh at this commit; undefined drops a guide or licence that's gone (JSON leaves it out).
    license: check.license,
    contributing: check.contributing,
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
    ...(sub.tags ? { tags: sub.tags } : {}),
    ...(sub.help ? { help: sub.help } : {}),
    ...fields,
  } as Listing)
}

/** A verify request: the same listing, now pinned to the newly reviewed commit. */
export function reverified(old: Listing, check: CheckResult, approval: Approval): Listing {
  if (check.repo.toLowerCase() !== old.repo.toLowerCase()) throw new Error(`The check ran on ${check.repo}, but the listing is ${old.repo}.`)
  return assertValid({ ...old, ...verifiedFields(check, approval) })
}

/** A details request: new tags and help, nothing else touched. Clearing a field removes it. */
export function withDetails(old: Listing, d: Details): Listing {
  if (d.id !== old.id) throw new Error(`The request is for "${d.id}", not "${old.id}".`)
  const { tags: _t, help: _h, ...rest } = old
  return assertValid({ ...rest, ...(d.tags ? { tags: d.tags } : {}), ...(d.help ? { help: d.help } : {}) })
}

/** "/approve" for a details request: no commit to name, since no code changes; a note is optional. */
export const isPlainApproval = (comment: string) => /^\/approve\b/i.test(comment.trim())

function assertValid(l: Listing): Listing {
  const errs = validateListing(l)
  if (errs.length) throw new Refusal(`The listing would be invalid: ${errs.join('; ')}`)
  return l
}

/**
 * Tags and help as they'll show: in the bot's comment for the reviewer and in the reply to the maker.
 * Tags and kinds are already-checked words; the note is the maker's text, so it's escaped.
 */
export function helpLines(v: { tags?: string[]; help?: Listing['help'] }): string[] {
  return [
    `Tags: ${v.tags?.join(', ') || 'none'}`,
    '',
    v.help ? `Looking for help with ${v.help.kinds.join(', ')}:` : 'Not looking for help.',
    ...(v.help ? ['', `<pre>${escapeHtml(v.help.note)}</pre>`] : []),
  ]
}

export type Kind = 'new' | 'verify' | 'details'

export function commitMessage(l: Listing, kind: Kind): string {
  if (kind === 'details') return `Update ${l.id}'s tags and help`
  return `${kind === 'new' ? 'List' : 'Re-verify'} ${l.id} at ${l.verifiedCommit.slice(0, 7)} (#${l.issue})`
}

/** The comment that tells the maker it's done. */
export function publishedMessage(l: Listing, kind: Kind, siteUrl: string): string {
  const link = siteUrl ? `${siteUrl.replace(/\/+$/, '')}/app/${l.id}` : l.id
  if (kind === 'details') return ['<!-- liftoff-publication -->', `Updated: **${l.name}** ${link}`, '', ...helpLines(l), '', 'It shows on the site with the next deploy.'].join('\n')
  return [
    '<!-- liftoff-publication -->',
    `${kind === 'new' ? 'Published and verified' : 'Updated and verified'}: **${l.name}** ${link}`,
    '',
    `Verified at commit \`${l.verifiedCommit.slice(0, 7)}\` by maintainer review. Verification applies only to that exact commit and is not a security audit.`,
    'It goes live on the site with the next deploy.',
  ].join('\n')
}
