// The vote server: the only part of liftoff that strangers can write to, so it does one thing.
// Contract in shared/votes.ts. Stores a random visitor id (cookie) and a salted hash of the address,
// never the address itself.

import { createHash, randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import type { VoteResult, VoteSummary } from '../shared/votes.ts'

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
  `)
  const q = {
    counts: db.prepare('SELECT listing, COUNT(*) AS n FROM votes GROUP BY listing'),
    mine: db.prepare('SELECT listing FROM votes WHERE visitor = ?'),
    has: db.prepare('SELECT 1 FROM votes WHERE listing = ? AND visitor = ?'),
    count: db.prepare('SELECT COUNT(*) AS n FROM votes WHERE listing = ?'),
    add: db.prepare('INSERT OR IGNORE INTO votes (listing, visitor, addr, at) VALUES (?, ?, ?, ?)'),
    remove: db.prepare('DELETE FROM votes WHERE listing = ? AND visitor = ?'),
    sameAddr: db.prepare('SELECT COUNT(*) AS n FROM votes WHERE addr = ? AND listing = ? AND at > ?'),
  }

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
        const counts: VoteSummary['counts'] = {}
        for (const row of q.counts.all() as { listing: string; n: number }[]) counts[row.listing] = Number(row.n)
        const visitor = visitorOf(req)
        const mine = visitor ? (q.mine.all(visitor) as { listing: string }[]).map((r) => r.listing) : []
        return send(res, 200, { counts, mine, plays: {}, playsWeek: {}, votesWeek: {} } satisfies VoteSummary)
      }

      const m = /^\/api\/votes\/([a-z0-9-]{1,40})$/.exec(url.pathname)
      if (!m || (req.method !== 'POST' && req.method !== 'DELETE')) return send(res, 404, { error: 'Not found.' })
      const id = m[1]

      if (cfg.allowedOrigin && req.headers.origin !== cfg.allowedOrigin) return send(res, 403, { error: 'Votes only count from the liftoff site.' })
      if (!cfg.listingIds().has(id)) return send(res, 404, { error: 'That app isn\'t listed.' })

      const ip = addressOf(req)
      const addr = hashAddr(ip)
      if (limited(addr)) return send(res, 429, { error: 'Lots of votes from your connection just now. Try again in a few minutes.' })

      let visitor = visitorOf(req)
      const fresh = visitor ? undefined : (visitor = randomBytes(16).toString('base64url'))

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
