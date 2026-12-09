// Starts the vote server. Settings come from the environment:
//   PORT (8787), HOST (127.0.0.1), DB_PATH (./data/votes.db), LISTINGS_DIR (../listings),
//   VOTE_SALT (required in production: a long random string, kept with the database),
//   ALLOWED_ORIGIN (e.g. https://liftoff.example), TRUST_PROXY=1 (behind Cloudflare),
//   TURNSTILE_SECRET (optional), SECURE_COOKIE=1.

import { mkdirSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { createVoteHandler } from './app.ts'

const env = process.env
const dbPath = resolve(env.DB_PATH ?? join(import.meta.dirname, 'data', 'votes.db'))
const listingsDir = resolve(env.LISTINGS_DIR ?? join(import.meta.dirname, '..', 'listings'))
const production = env.NODE_ENV === 'production'

if (production && (!env.VOTE_SALT || env.TRUST_PROXY !== '1')) {
  // Without TRUST_PROXY every visitor looks like Caddy's address and shares one set of limits.
  console.error('In production, set VOTE_SALT and TRUST_PROXY=1 (the server sits behind Caddy and Cloudflare).')
  process.exit(1)
}
mkdirSync(dirname(dbPath), { recursive: true })

// Listings change when the site is redeployed; re-read the folder at most once a minute.
let ids = new Set<string>()
let readAt = 0
function listingIds(): Set<string> {
  if (Date.now() - readAt > 60_000) {
    ids = new Set(readdirSync(listingsDir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)))
    readAt = Date.now()
  }
  return ids
}

const handler = createVoteHandler({
  dbPath,
  listingIds,
  salt: env.VOTE_SALT ?? 'dev-only-salt',
  allowedOrigin: env.ALLOWED_ORIGIN || undefined,
  trustProxy: env.TRUST_PROXY === '1',
  turnstileSecret: env.TURNSTILE_SECRET || undefined,
  secureCookie: env.SECURE_COOKIE === '1',
})

const port = Number(env.PORT ?? 8787)
const host = env.HOST ?? '127.0.0.1'
createServer(handler).listen(port, host, () => console.log(`liftoff votes on http://${host}:${port} (db ${dbPath}, listings ${listingsDir})`))
