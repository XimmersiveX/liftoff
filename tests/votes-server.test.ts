import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { createVoteHandler, type Config } from '../server/app.ts'

let server: Server | undefined
afterEach(() => new Promise<void>((r) => (server ? server.close(() => r()) : r())))

async function start(extra: Partial<Config> = {}) {
  const handler = createVoteHandler({ dbPath: ':memory:', listingIds: () => new Set(['demo', 'other']), salt: 'test', ...extra })
  server = createServer(handler)
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()))
  const base = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`
  /** A visitor: keeps its own cookie like a browser would. */
  const visitor = () => {
    let cookie = ''
    return async (method: string, path: string, init: RequestInit = {}) => {
      const res = await fetch(base + path, { method, ...init, headers: { ...(cookie ? { cookie } : {}), ...(init.headers as object) } })
      const set = res.headers.get('set-cookie')
      if (set) cookie = set.split(';')[0]
      return { status: res.status, body: (await res.json()) as any, set }
    }
  }
  return { visitor }
}

describe('vote server', () => {
  it('counts one vote per visitor and lets them take it back', async () => {
    const { visitor } = await start()
    const a = visitor()
    const first = await a('POST', '/api/votes/demo')
    expect(first.body).toEqual({ id: 'demo', count: 1, voted: true })
    expect(first.set).toMatch(/HttpOnly/)
    expect((await a('POST', '/api/votes/demo')).body.count).toBe(1)
    expect((await a('GET', '/api/votes')).body).toEqual({ counts: { demo: 1 }, mine: ['demo'], plays: {}, playsWeek: {}, votesWeek: { demo: 1 } })
    expect((await visitor()('POST', '/api/votes/demo')).body.count).toBe(2)
    expect((await a('DELETE', '/api/votes/demo')).body).toEqual({ id: 'demo', count: 1, voted: false })
  })

  it('counts an open once per visitor per day, and keeps 30 days of history', async () => {
    let t = Date.parse('2026-12-09T12:00:00Z')
    const { visitor } = await start({ now: () => t })
    const a = visitor()
    expect((await a('POST', '/api/plays/demo')).body).toEqual({ ok: true, counted: true })
    expect((await a('POST', '/api/plays/demo')).body.counted).toBe(false)
    await visitor()('POST', '/api/plays/demo')
    t += 86_400_000
    await a('POST', '/api/plays/demo')
    const summary = (await a('GET', '/api/votes')).body
    expect(summary.plays).toEqual({ demo: 3 })
    expect(summary.playsWeek).toEqual({ demo: 3 })
    const h = (await a('GET', '/api/plays/demo')).body
    expect(h.days).toHaveLength(30)
    expect(h.days.slice(-2)).toEqual([{ day: '2026-12-09', plays: 2 }, { day: '2026-12-10', plays: 1 }])
    t += 7 * 86_400_000
    expect((await a('GET', '/api/votes')).body.playsWeek).toEqual({})
    t += 40 * 86_400_000
    await visitor()('POST', '/api/plays/other') // the first open of a day clears rows past 30 days
    const later = (await a('GET', '/api/votes')).body
    expect(later.plays).toEqual({ demo: 3, other: 1 })
    expect((await a('GET', '/api/plays/demo')).body.days.every((d: { plays: number }) => d.plays === 0)).toBe(true)
    expect((await a('GET', '/api/plays/nope')).status).toBe(404)
  })

  it('caps opens from one address, and takes beacons without an Origin', async () => {
    const { visitor } = await start({ playsPerListingPerAddressPerDay: 2, allowedOrigin: 'https://liftoff.example' })
    expect((await visitor()('POST', '/api/plays/demo')).body.counted).toBe(true)
    expect((await visitor()('POST', '/api/plays/demo')).body.counted).toBe(true)
    expect((await visitor()('POST', '/api/plays/demo')).body.counted).toBe(false)
    expect((await visitor()('POST', '/api/plays/demo', { headers: { origin: 'https://evil.example' } })).status).toBe(403)
    expect((await visitor()('POST', '/api/votes/demo')).status).toBe(403)
  })

  it("doesn't spend the vote rate limit on opens", async () => {
    const { visitor } = await start({ rateLimit: 1 })
    const a = visitor()
    for (let i = 0; i < 3; i++) await a('POST', '/api/plays/demo')
    expect((await a('POST', '/api/votes/demo')).status).toBe(200)
  })

  it('refuses unknown listings and bad paths', async () => {
    const { visitor } = await start()
    expect((await visitor()('POST', '/api/votes/nope')).status).toBe(404)
    expect((await visitor()('POST', '/api/votes/../../etc')).status).toBe(404)
    expect((await visitor()('PUT', '/api/votes/demo')).status).toBe(404)
  })

  it('caps votes for one listing from one address, even with fresh cookies', async () => {
    const { visitor } = await start({ perListingPerAddressPerDay: 2 })
    expect((await visitor()('POST', '/api/votes/demo')).status).toBe(200)
    expect((await visitor()('POST', '/api/votes/demo')).status).toBe(200)
    const third = await visitor()('POST', '/api/votes/demo')
    expect(third.status).toBe(429)
    expect(third.body.error).toMatch(/several votes/)
    expect((await visitor()('POST', '/api/votes/other')).status).toBe(200)
  })

  it('rate-limits an address', async () => {
    const { visitor } = await start({ rateLimit: 3 })
    const a = visitor()
    for (let i = 0; i < 3; i++) expect((await a('POST', '/api/votes/demo')).status).toBe(200)
    expect((await a('POST', '/api/votes/demo')).status).toBe(429)
  })

  it('checks the origin when one is set', async () => {
    const { visitor } = await start({ allowedOrigin: 'https://liftoff.example' })
    expect((await visitor()('POST', '/api/votes/demo', { headers: { origin: 'https://evil.example' } })).status).toBe(403)
    expect((await visitor()('POST', '/api/votes/demo', { headers: { origin: 'https://liftoff.example' } })).status).toBe(200)
  })

  it('needs a Turnstile token when configured', async () => {
    const fake = (async (_u: string, init: RequestInit) => {
      const ok = (init.body as URLSearchParams).get('response') === 'good-token'
      return new Response(JSON.stringify({ success: ok }))
    }) as unknown as typeof fetch
    const { visitor } = await start({ turnstileSecret: 'test-secret', fetch: fake })
    const json = { 'content-type': 'application/json' }
    expect((await visitor()('POST', '/api/votes/demo', { headers: json, body: '{}' })).body.turnstile).toBe(true)
    expect((await visitor()('POST', '/api/votes/demo', { headers: json, body: JSON.stringify({ turnstile: 'bad' }) })).status).toBe(403)
    expect((await visitor()('POST', '/api/votes/demo', { headers: json, body: JSON.stringify({ turnstile: 'good-token' }) })).status).toBe(200)
  })

  it('ignores a forged cookie', async () => {
    const { visitor } = await start()
    const r = await visitor()('GET', '/api/votes', { headers: { cookie: "lv=' OR 1=1 --" } })
    expect(r.body.mine).toEqual([])
  })
})
