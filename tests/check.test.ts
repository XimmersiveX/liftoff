import { describe, expect, it } from 'vitest'
import { checkListing, escapeHtml, findCapabilities, toMarkdown } from '../scripts/lib/check.ts'

describe('findCapabilities', () => {
  const site = 'example-maker.github.io'
  it('ignores the site itself, relative URLs and font hosts', () => {
    const files = {
      'index.html': '<script src="js/app.js"></script><script src="https://example-maker.github.io/x.js"></script><link href="https://fonts.googleapis.com/css2">',
      'js/app.js': "fetch('data/levels.json'); fetch('/api/x')",
    }
    expect(findCapabilities(files, site)).toEqual([])
  })
  it('flags outside scripts, network calls, eval, redirects and miners with file and line', () => {
    const files = {
      'index.html': 'line one\n<script src="https://cdn.example.net/lib.js"></script>\n<meta http-equiv="refresh" content="0;url=x">',
      'js/app.js': "const a = 1\nfetch('https://api.example.org/track', { method: 'POST' })\neval(code)\nwindow.location = 'https://elsewhere.example/'\nnew CoinHive.Anonymous()",
    }
    const caps = findCapabilities(files, site)
    const ids = caps.map((c) => c.id)
    expect(ids).toEqual(expect.arrayContaining(['external-script', 'network', 'dynamic-code', 'redirect', 'crypto']))
    expect(caps.find((c) => c.id === 'external-script')!.hits[0]).toMatchObject({ path: 'index.html', line: 2 })
    expect(caps.find((c) => c.id === 'network')!.hits[0]).toMatchObject({ path: 'js/app.js', line: 2 })
    expect(caps.find((c) => c.id === 'redirect')!.hits).toHaveLength(2)
  })
  it('flags XHR and localhost calls, and window.open separately', () => {
    const files = { 'a.js': "xhr.open('POST', 'https://collector.example/x')\nfetch('http://localhost:3000/api')\nwindow.open('https://docs.example/')" }
    const caps = findCapabilities(files, site)
    expect(caps.find((c) => c.id === 'network')!.hits.map((h) => h.line)).toEqual([1, 2])
    expect(caps.find((c) => c.id === 'opens-window')!.hits.map((h) => h.line)).toEqual([3])
  })
  it('does not scan non-code files', () => {
    expect(findCapabilities({ 'README.md': "fetch('https://api.example.org')" }, site)).toEqual([])
  })
})

/** A fake GitHub plus live site, answering from a table of URL → response. */
function fakeFetch(routes: Record<string, { status?: number; json?: unknown; text?: string; type?: string }>): typeof fetch {
  return (async (input: string | URL) => {
    const url = String(input)
    const r = routes[url]
    if (!r) return new Response('not found', { status: 404 })
    const body = r.json !== undefined ? JSON.stringify(r.json) : (r.text ?? '')
    const res = new Response(body, { status: r.status ?? 200, headers: { 'content-type': r.type ?? (r.json !== undefined ? 'application/json' : 'text/html') } })
    Object.defineProperty(res, 'url', { value: url })
    return res
  }) as typeof fetch
}

const SHA = 'c'.repeat(40)
const API = 'https://api.github.com/repos/example-maker/demo'
const RAW = `https://raw.githubusercontent.com/example-maker/demo/${SHA}`
const PAGE = '<!doctype html><title>Demo</title><script src="game.js"></script>'

function repoRoutes(extraFiles: Record<string, string> = {}) {
  const files: Record<string, string> = { 'README.md': '# Demo', 'LICENSE': 'MIT', 'index.html': PAGE, 'game.js': 'let x = 1', ...extraFiles }
  const routes: Parameters<typeof fakeFetch>[0] = {
    [API]: { json: { private: false, archived: false, default_branch: 'main', html_url: 'https://github.com/example-maker/demo', full_name: 'example-maker/demo' } },
    [`${API}/commits/main`]: { json: { sha: SHA } },
    [`${API}/git/trees/${SHA}?recursive=1`]: { json: { truncated: false, tree: [...Object.keys(files), 'preview.png'].map((path) => ({ path, type: 'blob', size: 10 })) } },
    'https://example-maker.github.io/demo/': { text: PAGE },
  }
  for (const [p, t] of Object.entries(files)) routes[`${RAW}/${p}`] = { text: t, type: 'text/plain' }
  return routes
}

describe('checkListing', () => {
  it('passes a clean plain site and pins the commit and preview', async () => {
    const r = await checkListing('example-maker/demo', 'https://example-maker.github.io/demo/', { fetch: fakeFetch(repoRoutes()) })
    expect(r.outcome).toBe('ready')
    expect(r.commit).toBe(SHA)
    expect(r.preview).toBe(`${RAW}/preview.png`)
    expect(r.items.map((i) => i.text).join('\n')).toMatch(/matches the repo/)
    expect(toMarkdown(r)).toContain(`<!-- liftoff-commit:${SHA} -->`)
    expect(toMarkdown(r)).toContain('not a security audit')
  })
  it('fails on a key in the code', async () => {
    const key = ['sk', 'ant', 'x'.repeat(48)].join('-')
    const r = await checkListing('example-maker/demo', 'https://example-maker.github.io/demo/', { fetch: fakeFetch(repoRoutes({ 'config.js': `const k = "${key}"` })) })
    expect(r.outcome).toBe('fail')
    expect(toMarkdown(r)).not.toContain(key)
  })
  it('fails on a private repo without reading it', async () => {
    const routes = repoRoutes()
    routes[API] = { json: { private: true, default_branch: 'main', full_name: 'example-maker/demo' } }
    const r = await checkListing('example-maker/demo', 'https://example-maker.github.io/demo/', { fetch: fakeFetch(routes) })
    expect(r.outcome).toBe('fail')
    expect(r.commit).toBe('')
  })
  it('fails when the site is down or on another account', async () => {
    const routes = repoRoutes()
    delete routes['https://example-maker.github.io/demo/']
    expect((await checkListing('example-maker/demo', 'https://example-maker.github.io/demo/', { fetch: fakeFetch(routes) })).outcome).toBe('fail')
    expect((await checkListing('example-maker/demo', 'https://someone-else.github.io/demo/', { fetch: fakeFetch(repoRoutes()) })).outcome).toBe('fail')
  })
  it('escapes repo text so it cannot hide parts of the comment', async () => {
    const r = await checkListing('example-maker/demo', 'https://example-maker.github.io/demo/', {
      fetch: fakeFetch(repoRoutes({ 'game.js': "fetch('https://evil.example/x') <!-- `hidden` [link](x)" })),
    })
    const md = toMarkdown(r)
    expect(md).not.toContain('<!-- `hidden`')
    expect(md).toContain('&lt;!-- &#96;hidden&#96;')
    expect(escapeHtml('<b>')).toBe('&lt;b&gt;')
  })
  it('warns when someone other than the owner submits', async () => {
    const r = await checkListing('example-maker/demo', 'https://example-maker.github.io/demo/', { fetch: fakeFetch(repoRoutes()), submitter: 'someone-else' })
    expect(r.items.some((i) => i.mark === 'warn' && /belongs to example-maker/.test(i.text))).toBe(true)
    const own = await checkListing('example-maker/demo', 'https://example-maker.github.io/demo/', { fetch: fakeFetch(repoRoutes()), submitter: 'Example-Maker' })
    expect(own.items.some((i) => /belongs to/.test(i.text))).toBe(false)
  })
  it('asks for review when the code talks to another server', async () => {
    const r = await checkListing('example-maker/demo', 'https://example-maker.github.io/demo/', {
      fetch: fakeFetch(repoRoutes({ 'game.js': "fetch('https://scores.example.org/save')" })),
    })
    expect(r.outcome).toBe('review')
    expect(toMarkdown(r)).toContain(`https://github.com/example-maker/demo/blob/${SHA}/game.js#L1`)
  })
})
