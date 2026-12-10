// The vote server: the only part of liftoff that strangers can write to, so it does one thing.
// Contract in shared/votes.ts. Stores a random visitor id (cookie) and a salted hash of the address,
// never the address itself.

import { createHash, randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { PLAY_DAYS, type PlayHistory, type VoteResult, type VoteSummary } from '../shared/votes.ts'

export interface Config {
  /** SQLite file, or ':memory:'. */
  dbPath: string
  /** Listing ids that can be voted on (re-read by the caller as listings change). */
  listingIds: () => Set<string>
  /** Secret mixed into address hashes so they can't be reversed with a lookup table. */
  salt: string
  /** When set, POST/DELETE must come from this origin (e.g. https://liftoff.example). */
  allowedOrigin?: string
  /** Take the visitor's address from CF-Connecting-IP (behind the Cloudflare tunnel) instead of the socket. */
  trustProxy?: boolean
  /** Cloudflare Turnstile secret; when set, every vote needs a valid token. */
  turnstileSecret?: string
  /** Mark the cookie Secure (on for anything served over https). */
  secureCookie?: boolean
  /** Votes and unvotes per address per 10 minutes. */
  rateLimit?: number
  /** Votes for one listing per address per day, across visitor ids (stops cookie-clearing stuffing). */
  perListingPerAddressPerDay?: number
  /** Opens of one listing counted per address per day, across visitor ids. */
  playsPerListingPerAddressPerDay?: number
  fetch?: typeof fetch
  now?: () => number
}

const COOKIE = 'lv'
const VISITOR = /^[A-Za-z0-9_-]{22}$/
const DAY = 86_400_000

export function createVoteHandler(cfg: Config) {
  const now = cfg.now ?? Date.now
  const f = cfg.fetch ?? fetch
  const rateLimit = cfg.rateLimit ?? 60
  const perListing = cfg.perListingPerAddressPerDay ?? 3
  const playsPerListing = cfg.playsPerListingPerAddressPerDay ?? 5

  const db = new DatabaseSync(cfg.dbPath)
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS votes (
      listing TEXT NOT NULL,
      visitor TEXT NOT NULL,
      addr TEXT NOT NULL,
      at INTEGER NOT NULL,
      PRIMARY KEY (listing, visitor)
    );
    CREATE INDEX IF NOT EXISTS votes_addr ON votes (addr, listing, at);
    CREATE INDEX IF NOT EXISTS votes_at ON votes (at);
    -- "Open the app" presses: one per visitor per listing per UTC day. Rows older than PLAY_DAYS are
    -- deleted (they only serve same-day de-duplication and the chart); play_totals keeps the all-time count.
    CREATE TABLE IF NOT EXISTS plays (
      listing TEXT NOT NULL,
      day TEXT NOT NULL,
      visitor TEXT NOT NULL,
      addr TEXT NOT NULL,
      PRIMARY KEY (listing, day, visitor)
    );
    CREATE INDEX IF NOT EXISTS plays_addr ON plays (addr, listing, day);
    CREATE TABLE IF NOT EXISTS play_totals (listing TEXT PRIMARY KEY, n INTEGER NOT NULL);
  `)
  const q = {
    counts: db.prepare('SELECT listing, COUNT(*) AS n FROM votes GROUP BY listing'),
    mine: db.prepare('SELECT listing FROM votes WHERE visitor = ?'),
    has: db.prepare('SELECT 1 FROM votes WHERE listing = ? AND visitor = ?'),
    count: db.prepare('SELECT COUNT(*) AS n FROM votes WHERE listing = ?'),
    add: db.prepare('INSERT OR IGNORE INTO votes (listing, visitor, addr, at) VALUES (?, ?, ?, ?)'),
    remove: db.prepare('DELETE FROM votes WHERE listing = ? AND visitor = ?'),
    sameAddr: db.prepare('SELECT COUNT(*) AS n FROM votes WHERE addr = ? AND listing = ? AND at > ?'),
    votesSince: db.prepare('SELECT listing, COUNT(*) AS n FROM votes WHERE at > ? GROUP BY listing'),
    plays: db.prepare('SELECT listing, n FROM play_totals'),
    bumpTotal: db.prepare('INSERT INTO play_totals (listing, n) VALUES (?, 1) ON CONFLICT (listing) DO UPDATE SET n = n + 1'),
    prune: db.prepare('DELETE FROM plays WHERE day < ?'),
    playsSince: db.prepare('SELECT listing, COUNT(*) AS n FROM plays WHERE day >= ? GROUP BY listing'),
    playDays: db.prepare('SELECT day, COUNT(*) AS n FROM plays WHERE listing = ? AND day >= ? GROUP BY day'),
    addPlay: db.prepare('INSERT OR IGNORE INTO plays (listing, visitor, day, addr) VALUES (?, ?, ?, ?)'),
    samePlayAddr: db.prepare('SELECT COUNT(*) AS n FROM plays WHERE addr = ? AND listing = ? AND day = ?'),
  }

  /** The last day old plays were deleted (once a day, on the first play of the day). */
  let pruned = ''

  /** listing → n, from a GROUP BY listing query. */
  const tally = (rows: unknown[]) => Object.fromEntries((rows as { listing: string; n: number }[]).map((r) => [r.listing, Number(r.n)]))
  const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10)

  // Sliding-window rate limit per address hash, in memory (a restart forgets it, which is fine).
  const recent = new Map<string, number[]>()
  function limited(addr: string): boolean {
    const t = now()
    const list = (recent.get(addr) ?? []).filter((x) => t - x < 600_000)
    list.push(t)
    recent.set(addr, list)
    if (recent.size > 50_000) recent.clear()
    return list.length > rateLimit
  }

  const hashAddr = (ip: string) => createHash('sha256').update(cfg.salt).update(ip).digest('base64url').slice(0, 22)

  function addressOf(req: IncomingMessage): string {
    const forwarded = cfg.trustProxy ? req.headers['cf-connecting-ip'] : undefined
    return (typeof forwarded === 'string' && forwarded) || req.socket.remoteAddress || 'unknown'
  }

  function visitorOf(req: IncomingMessage): string | null {
    const m = /(?:^|;\s*)lv=([^;]+)/.exec(req.headers.cookie ?? '')
    return m && VISITOR.test(m[1]) ? m[1] : null
  }

  function send(res: ServerResponse, status: number, body: unknown, setVisitor?: string) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    }
    if (setVisitor) {
      headers['Set-Cookie'] = `${COOKIE}=${setVisitor}; Path=/api; Max-Age=31536000; HttpOnly; SameSite=Lax${cfg.secureCookie ? '; Secure' : ''}`
    }
    res.writeHead(status, headers).end(JSON.stringify(body))
  }

  async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
    let size = 0
    const chunks: Buffer[] = []
    for await (const c of req) {
      size += (c as Buffer).length
      if (size > 4096) throw new Error('too big')
      chunks.push(c as Buffer)
    }
    if (!size) return {}
    try {
      const v = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      return v && typeof v === 'object' ? v : {}
    } catch {
      return {}
    }
  }

  async function turnstileOk(token: unknown, ip: string): Promise<boolean> {
    if (!cfg.turnstileSecret) return true
    if (typeof token !== 'string' || !token || token.length > 2048) return false
    try {
      const r = await f('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        body: new URLSearchParams({ secret: cfg.turnstileSecret, response: token, remoteip: ip }),
        signal: AbortSignal.timeout(5000),
      })
      return ((await r.json()) as { success?: boolean }).success === true
    } catch {
      return false
    }
  }

  const countOf = (id: string) => Number((q.count.get(id) as { n: number }).n)

  return async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    try {
      const url = new URL(req.url ?? '/', 'http://local')
      if (url.pathname === '/api/health') return send(res, 200, { ok: true })

      if (url.pathname === '/api/votes' && req.method === 'GET') {
        const t = now()
        const visitor = visitorOf(req)
        const mine = visitor ? (q.mine.all(visitor) as { listing: string }[]).map((r) => r.listing) : []
        return send(res, 200, {
          counts: tally(q.counts.all()),
          mine,
          plays: tally(q.plays.all()),
          playsWeek: tally(q.playsSince.all(dayOf(t - 6 * DAY))),
          votesWeek: tally(q.votesSince.all(t - 7 * DAY)),
        } satisfies VoteSummary)
      }

      const p = /^\/api\/plays\/([a-z0-9-]{1,40})$/.exec(url.pathname)
      if (p && req.method === 'GET') {
        if (!cfg.listingIds().has(p[1])) return send(res, 404, { error: 'That app isn\'t listed.' })
        const t = now()
        const found = new Map((q.playDays.all(p[1], dayOf(t - (PLAY_DAYS - 1) * DAY)) as { day: string; n: number }[]).map((r) => [r.day, Number(r.n)]))
        const days = Array.from({ length: PLAY_DAYS }, (_, i) => dayOf(t - (PLAY_DAYS - 1 - i) * DAY)).map((day) => ({ day, plays: found.get(day) ?? 0 }))
        return send(res, 200, { id: p[1], days } satisfies PlayHistory)
      }

      const m = /^\/api\/votes\/([a-z0-9-]{1,40})$/.exec(url.pathname)
      const isPlay = Boolean(p && req.method === 'POST')
      if (!isPlay && (!m || (req.method !== 'POST' && req.method !== 'DELETE'))) return send(res, 404, { error: 'Not found.' })
      const id = isPlay ? p![1] : m![1]

      // A beacon may come without an Origin header; one from another site is refused.
      const origin = req.headers.origin
      if (cfg.allowedOrigin && origin !== cfg.allowedOrigin && !(isPlay && origin === undefined)) {
        return send(res, 403, { error: 'Votes only count from the liftoff site.' })
      }
      if (!cfg.listingIds().has(id)) return send(res, 404, { error: 'That app isn\'t listed.' })

      const ip = addressOf(req)
      const addr = hashAddr(ip)
      // Opens are already capped per address per listing per day; only votes spend the rate limit.
      if (!isPlay && limited(addr)) return send(res, 429, { error: 'Lots of votes from your connection just now. Try again in a few minutes.' })

      let visitor = visitorOf(req)
      const fresh = visitor ? undefined : (visitor = randomBytes(16).toString('base64url'))

      if (isPlay) {
        // Counted once per visitor per day, and only a few times per address, so reloads and fresh
        // cookies don't run the number up. The answer is the same either way.
        const day = dayOf(now())
        const sameAddr = Number((q.samePlayAddr.get(addr, id, day) as { n: number }).n)
        const counted = sameAddr < playsPerListing && Number(q.addPlay.run(id, visitor, day, addr).changes) > 0
        if (counted) q.bumpTotal.run(id)
        if (day !== pruned) {
          q.prune.run(dayOf(now() - PLAY_DAYS * DAY))
          pruned = day
        }
        return send(res, 200, { ok: true, counted }, fresh)
      }

      if (req.method === 'DELETE') {
        q.remove.run(id, visitor)
        return send(res, 200, { id, count: countOf(id), voted: false } satisfies VoteResult, fresh)
      }

      let body: Record<string, unknown>
      try {
        body = await readBody(req)
      } catch {
        return send(res, 413, { error: 'That request was too big.' })
      }
      if (!(await turnstileOk(body.turnstile, ip))) return send(res, 403, { error: 'Please confirm you\'re a person, then vote again.', turnstile: true })

      if (!q.has.get(id, visitor)) {
        const sameAddr = Number((q.sameAddr.get(addr, id, now() - DAY) as { n: number }).n)
        if (sameAddr >= perListing) return send(res, 429, { error: 'This app already has several votes from your connection today.' })
        q.add.run(id, visitor, addr, now())
      }
      return send(res, 200, { id, count: countOf(id), voted: true } satisfies VoteResult, fresh)
    } catch (e) {
      console.error(e)
      if (!res.headersSent) send(res, 500, { error: 'Voting hit a problem. Try again later.' })
    }
  }
}
