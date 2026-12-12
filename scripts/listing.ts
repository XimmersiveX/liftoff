// The listing bot's command line, run by .github/workflows/ (and by hand for testing).
//
//   node scripts/listing.ts check   --repo owner/name --url https://... [--commit SHA]
//   node scripts/listing.ts check   --body-file issue.md [--maker LOGIN] [--out comment.md]
//   node scripts/listing.ts publish --body-file issue.md --comment-file approve.md --issue N --maker LOGIN
//                                   --out reply.md --message-file commit.txt
//   node scripts/listing.ts recheck
//   node scripts/listing.ts stats   [--out generated/stats.json]   (stars and forks for the site build)
//
// GITHUB_TOKEN is used when set; SITE_URL makes links in the publish reply. The logic lives in
// scripts/lib/ (tested); this file only reads and writes.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { nowIso, validateListing, type Listing } from '../shared/listing.ts'
import { CHECK_MARKER, checkListing, escapeHtml, formProblemMarkdown, pool, toMarkdown } from './lib/check.ts'
import { LABELS, isDetailsForm, parseIssueForm, readDetails, readSubmission, type Details, type Submission } from './lib/issue.ts'
import { type Kind, Refusal, commitMessage, helpLines, isPlainApproval, newListing, parseApproval, publishedMessage, reverified, withDetails } from './lib/publish.ts'
import { recheckListing } from './lib/recheck.ts'
import { collectStats } from './lib/stats.ts'
import type { StatsFile } from '../shared/stats.ts'

const LISTINGS_DIR = join(import.meta.dirname, '..', 'listings')
const token = process.env.GITHUB_TOKEN || undefined

/**
 * Every listing file by id. A broken file throws, unless `skipBroken` (the stats for the site build,
 * which skips a broken file as the site does, so one can't stop every deploy).
 */
function readListings({ skipBroken = false } = {}): Map<string, Listing> {
  const out = new Map<string, Listing>()
  for (const f of readdirSync(LISTINGS_DIR).filter((f) => f.endsWith('.json'))) {
    try {
      const l = JSON.parse(readFileSync(join(LISTINGS_DIR, f), 'utf8')) as Listing
      const errs = validateListing(l)
      if (errs.length) throw new Error(`listings/${f}: ${errs.join('; ')}`)
      if (`${l.id}.json` !== f) throw new Error(`listings/${f}: id "${l.id}" doesn't match the file name`)
      out.set(l.id, l)
    } catch (e) {
      if (!skipBroken) throw e
      console.warn(`Skipped ${e instanceof SyntaxError ? `listings/${f}: not JSON` : (e as Error).message}`)
    }
  }
  return out
}

const writeListing = (l: Listing) => writeFileSync(join(LISTINGS_DIR, `${l.id}.json`), JSON.stringify(l, null, 2) + '\n')

/** Write to a file when one is given, else print. */
const emit = (text: string, file?: string) => (file ? writeFileSync(file, text + '\n') : console.log(text))

type Target = { kind: 'new'; sub: Submission } | { kind: 'verify'; listing: Listing } | { kind: 'details'; listing: Listing; details: Details }

/**
 * What a form asks for: a new listing, re-verifying an existing one (the verify form has a listing
 * id), or new tags and help for one (the details form has a listing id and help fields).
 */
function target(body: string): Target | { errors: string[] } {
  if (isDetailsForm(body)) {
    const d = readDetails(body)
    if (!d.ok) return { errors: d.errors }
    const listing = readListings().get(d.value.id)
    return listing ? { kind: 'details', listing, details: d.value } : { errors: [`There's no listing with the id "${d.value.id}".`] }
  }
  const id = (parseIssueForm(body)[LABELS.listing] ?? '').trim().toLowerCase()
  if (id) {
    const listing = readListings().get(id)
    return listing ? { kind: 'verify', listing } : { errors: [`There's no listing with the id "${id}".`] }
  }
  const sub = readSubmission(body)
  return sub.ok ? { kind: 'new', sub: sub.value } : { errors: sub.errors }
}

const repoAndUrl = (t: Target) => (t.kind === 'new' ? t.sub : t.listing)

/** What will be shown on liftoff, echoed so the reviewer sees the exact text being approved. */
function submissionMarkdown(v: Submission): string {
  return ['', '### What will be listed', '', `**${escapeHtml(v.name)}** (${v.category}): ${escapeHtml(v.tagline)}`, '', `<pre>${escapeHtml(v.description)}</pre>`, '', `Live site: ${escapeHtml(v.url)}`, '', ...helpLines(v)].join('\n')
}

/** The bot's comment on a details request: no code check, just what would change and who may ask. */
function detailsMarkdown(t: Extract<Target, { kind: 'details' }>, maker?: string): string {
  const own = !maker || maker.toLowerCase() === t.listing.maker.toLowerCase()
  return [
    CHECK_MARKER,
    `### Details for **${escapeHtml(t.listing.name)}**`,
    '',
    own ? 'From now on:' : `❌ Only ${t.listing.maker}, who listed it, can change its details.`,
    '',
    ...helpLines(t.details),
    '',
    'A maintainer approves this with `/approve`. No code is checked: the listing stays at its reviewed commit.',
  ].join('\n')
}

async function check(a: Args) {
  if (!a['body-file']) {
    if (!a.repo || !a.url) throw new Error('check needs --repo and --url, or --body-file')
    emit(toMarkdown(await checkListing(a.repo, a.url, { token, commit: a.commit, submitter: a.maker })), a.out)
    return
  }
  const t = target(readFileSync(a['body-file'], 'utf8'))
  if ('errors' in t) return emit(formProblemMarkdown(t.errors), a.out)
  if (t.kind === 'details') return emit(detailsMarkdown(t, a.maker), a.out)
  const { repo, url } = repoAndUrl(t)
  const r = await checkListing(repo, url, { token, submitter: a.maker })
  emit(toMarkdown(r, t.kind === 'new' ? submissionMarkdown(t.sub) : ''), a.out)
}

async function publish(a: Args) {
  const { 'body-file': bodyFile, 'comment-file': commentFile, issue, maker, out, 'message-file': messageFile } = a
  if (!bodyFile || !commentFile || !issue || !maker || !out || !messageFile) {
    throw new Error('publish needs --body-file, --comment-file, --issue, --maker, --out and --message-file')
  }
  try {
    const comment = readFileSync(commentFile, 'utf8')
    const t = target(readFileSync(bodyFile, 'utf8'))
    if ('errors' in t) throw new Refusal(t.errors.join(' '))
    if (t.kind !== 'new' && t.listing.maker.toLowerCase() !== maker.toLowerCase()) {
      throw new Refusal(`Only ${t.listing.maker}, who listed it, can ask for this.`)
    }
    if (t.kind === 'details') {
      if (!isPlainApproval(comment)) throw new Refusal('Approve with `/approve`.')
      const listing = withDetails(t.listing, t.details)
      return finishPublish(listing, 'details', out, messageFile)
    }
    const approval = parseApproval(comment)
    if ('error' in approval) throw new Refusal(approval.error)

    // Check again at exactly the commit the maintainer named, so what's published is what was reviewed.
    const { repo, url } = repoAndUrl(t)
    const result = await checkListing(repo, url, { token, commit: approval.commit, submitter: maker })
    const meta = { review: approval.review, maker, issue: Number(issue), at: nowIso() }
    let listing: Listing
    if (t.kind === 'verify') listing = reverified(t.listing, result, meta)
    else {
      const existing = readListings()
      const same = [...existing.values()].find((l) => l.repo.toLowerCase() === result.repo.toLowerCase() && l.url === t.sub.url)
      if (same) throw new Refusal(`This app is already listed as "${same.id}". Use the verify form for updates.`)
      listing = newListing(t.sub, result, meta, new Set(existing.keys()))
    }
    finishPublish(listing, t.kind, out, messageFile)
  } catch (e) {
    emit(`Not published: ${escapeHtml((e as Error).message)}`, out)
    // Turned down with the reason in the reply: no message file, so the workflow comments and stops.
    if (e instanceof Refusal) return console.log(`Not published: ${(e as Error).message}`)
    throw e
  }
}

function finishPublish(listing: Listing, kind: Kind, out: string, messageFile: string) {
  writeListing(listing)
  writeFileSync(messageFile, commitMessage(listing, kind) + '\n')
  emit(publishedMessage(listing, kind, process.env.SITE_URL ?? ''), out)
  console.log(commitMessage(listing, kind))
}

async function recheck() {
  const changed: Listing[] = []
  await pool([...readListings().values()], 5, async (l) => {
    const next = await recheckListing(l, { token })
    if (next) changed.push(next)
  })
  for (const l of changed) {
    writeListing(l)
    console.log(`${l.id}: ${l.latestCommit !== l.verifiedCommit ? 'update unverified' : 'verified'}${l.siteUp ? '' : ', down'}`)
  }
  if (!changed.length) console.log('No changes.')
}

async function stats(a: Args) {
  const listings = [...readListings({ skipBroken: true }).values()]
  const file: StatsFile = { at: nowIso(), repos: await collectStats(listings, { token }) }
  // The site reads this exact path (src/lib/useStats.ts).
  const out = a.out ?? join(import.meta.dirname, '..', 'generated', 'stats.json')
  mkdirSync(dirname(out), { recursive: true })
  emit(JSON.stringify(file, null, 2), out)
  const missed = listings.filter((l) => !file.repos[l.id]).map((l) => l.id)
  console.log(`Stats for ${Object.keys(file.repos).length} of ${listings.length} listings${missed.length ? ` (GitHub didn't answer for ${missed.join(', ')})` : ''}.`)
  const noWeek = listings.filter((l) => file.repos[l.id] && file.repos[l.id].starsWeek === undefined).map((l) => l.id)
  if (noWeek.length) console.warn(`GitHub's star history didn't answer for ${noWeek.join(', ')}: they show no stars this week.`)
}

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: Object.fromEntries(
    ['repo', 'url', 'commit', 'body-file', 'comment-file', 'issue', 'maker', 'out', 'message-file'].map((k) => [k, { type: 'string' as const }]),
  ),
})
type Args = Record<string, string | undefined>

const commands: Record<string, (a: Args) => Promise<void>> = { check, publish, recheck, stats }
const run = commands[positionals[0] ?? '']
if (!run) {
  console.error('Usage: node scripts/listing.ts check|publish|recheck|stats [options] (see the top of this file)')
  process.exit(2)
}
try {
  await run(values as Args)
} catch (e) {
  console.error((e as Error).message)
  process.exit(1)
}
