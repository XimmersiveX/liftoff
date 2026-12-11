// The listing check: what the bot runs on a submission before a person reviews it.
// Reads the repo through GitHub's API at one exact commit and fetches the live site once.
// Like Omarchy's marketplace baseline it only spots documented patterns: it is not a security audit.

import { allowedHost, pagesOwnerMatches } from '../../shared/listing.ts'
import { findSecrets } from './secrets.ts'

export type Mark = 'pass' | 'fail' | 'warn' | 'info'

export interface Item {
  mark: Mark
  text: string
}

/** Something the code can do that a reviewer should look at, with where it happens. */
export interface Capability {
  id: string
  title: string
  why: string
  hits: { path: string; line: number; snippet: string }[]
}

export interface CheckResult {
  repo: string
  url: string
  /** Full SHA everything was checked at ('' when the repo couldn't be read). */
  commit: string
  defaultBranch: string
  items: Item[]
  capabilities: Capability[]
  /** raw.githubusercontent.com URL of a preview image at the commit, if one was found. */
  preview?: string
  /** SPDX id of the licence GitHub detects ("MIT"), when it recognises one. */
  license?: string
  /** Path of the contributing guide at the commit, if there is one. */
  contributing?: string
  /** fail: something must change. review: a person must look at the capabilities. ready: nothing flagged. */
  outcome: 'fail' | 'review' | 'ready'
}

export interface CheckOptions {
  fetch?: typeof fetch
  /** GitHub token (the Action's GITHUB_TOKEN); optional, but unauthenticated calls are limited to 60 an hour. */
  token?: string
  /** Check this commit instead of the default branch's newest. */
  commit?: string
  /** GitHub login of whoever submitted the issue; flagged when it isn't the repo's owner. */
  submitter?: string
}

const TEXT_FILE = /\.(html?|m?js|cjs|jsx|tsx?|css|json|webmanifest|svg|txt|md)$/i
const CODE = /\.(html?|m?js|cjs|jsx|tsx?)$/i
const SKIP = /(^|\/)(node_modules|\.git|vendor)\//
const MAX_FILES = 300
const MAX_FILE_BYTES = 500_000

class CheckError extends Error {}

/** Same-site references and well-known asset hosts are fine; anything else is listed for the reviewer. */
const QUIET_HOSTS = /^(fonts\.googleapis\.com|fonts\.gstatic\.com|raw\.githubusercontent\.com)$/

interface Pattern {
  id: string
  title: string
  why: string
  re: RegExp
  /** Only report when the matched URL's host isn't the site's own. */
  external?: boolean
}

const PATTERNS: Pattern[] = [
  {
    id: 'external-script',
    title: 'Loads scripts from other sites',
    why: 'Code from another site can change at any time without a new commit, so what we reviewed may not be what runs.',
    re: /<script[^>]+src\s*=\s*["'](https?:)?\/\/([^/"']+)/gi,
    external: true,
  },
  {
    id: 'network',
    title: 'Talks to other servers',
    why: 'The app sends or fetches data elsewhere. The reviewer checks what is sent and that it matches what the app says it does.',
    re: /\b(?:fetch|new\s+WebSocket|new\s+EventSource|navigator\.sendBeacon)\s*\(\s*[`"'](https?:|wss?:)?\/\/([^/`"']+)|\.open\s*\(\s*["'`][A-Za-z]+["'`]\s*,\s*[`"'](https?:)?\/\/([^/`"']+)/gi,
    external: true,
  },
  {
    id: 'opens-window',
    title: 'Opens another site in a new window',
    why: 'Usually a plain link out; the reviewer checks where it goes.',
    re: /\bwindow\.open\s*\(\s*[`"'](https?:)?\/\/([^/`"']+)/gi,
    external: true,
  },
  {
    id: 'external-form',
    title: 'Sends a form to another site',
    why: 'Forms that post elsewhere are how phishing works; the reviewer checks what is collected and where it goes.',
    re: /<form[^>]+action\s*=\s*["'](https?:)?\/\/([^/"']+)/gi,
    external: true,
  },
  {
    id: 'external-frame',
    title: 'Embeds another site',
    why: 'An embedded page is outside what we reviewed.',
    re: /<iframe[^>]+src\s*=\s*["'](https?:)?\/\/([^/"']+)/gi,
    external: true,
  },
  {
    id: 'dynamic-code',
    title: 'Runs code built from text',
    why: 'eval and new Function can run code that is not in the repo, which hides what the app really does.',
    re: /\b(eval\s*\(|new\s+Function\s*\(|setTimeout\s*\(\s*["'`]|setInterval\s*\(\s*["'`])/g,
  },
  {
    id: 'redirect',
    title: 'Sends visitors to another site',
    why: 'An automatic redirect can turn a listed app into a door to somewhere else.',
    re: /\b(?:window\.|document\.)?location(?:\.href)?\s*=\s*["'`](https?:)?\/\/([^/"'`]+)|location\.(?:replace|assign)\s*\(\s*["'`](https?:)?\/\/([^/"'`]+)|<meta[^>]+http-equiv\s*=\s*["']refresh/gi,
    external: true,
  },
  {
    id: 'crypto',
    title: 'Mentions crypto mining or wallets',
    why: 'Browser miners and wallet requests are a common abuse; the reviewer confirms what this is for.',
    re: /\b(coinhive|cryptonight|webminer|coin-?hive|window\.ethereum|eth_requestAccounts|solana\.connect)\b/gi,
  },
  {
    id: 'service-worker',
    title: 'Installs a service worker',
    why: 'A service worker keeps running code from the cache after the site changes; normal for apps that work offline.',
    re: /serviceWorker\.register\s*\(/g,
  },
]

const MAX_HITS = 10

/** 1-based line number of a character offset. */
function lineAt(text: string, index: number): number {
  let n = 1
  for (let i = text.indexOf('\n'); i !== -1 && i < index; i = text.indexOf('\n', i + 1)) n++
  return n
}

/** A repo path as it goes into a URL: each segment encoded, slashes kept. */
export const encodePath = (p: string) => p.split('/').map(encodeURIComponent).join('/')

/** Run `fn` over items with at most `limit` in flight. */
export async function pool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) await fn(items[next++])
  }))
}

const USER_AGENT = 'liftoff-listing-bot'

function hostOf(m: RegExpMatchArray): string | null {
  // The host is the last non-empty group that looks like a host name.
  for (let i = m.length - 1; i > 0; i--) if (m[i] && /^[A-Za-z0-9.-]+(:\d+)?$/.test(m[i])) return m[i].toLowerCase()
  return null
}

/** Scan files for the patterns; `siteHost` is the listing's own host, which never counts as external. */
export function findCapabilities(files: Record<string, string>, siteHost: string): Capability[] {
  const out: Capability[] = []
  for (const p of PATTERNS) {
    const hits: Capability['hits'] = []
    for (const [path, text] of Object.entries(files)) {
      if (!CODE.test(path) || hits.length >= MAX_HITS) continue
      let lines: string[] | undefined
      for (const m of text.matchAll(p.re)) {
        if (hits.length >= MAX_HITS) break
        if (p.external) {
          const host = hostOf(m)
          // A meta refresh has no host group; anything else without a host is a relative URL.
          if (host === null && !/http-equiv/i.test(m[0])) continue
          if (host && (host === siteHost || QUIET_HOSTS.test(host))) continue
        }
        lines ??= text.split('\n')
        const line = lineAt(text, m.index)
        hits.push({ path, line, snippet: lines[line - 1].trim().slice(0, 160) })
      }
    }
    if (hits.length) out.push({ id: p.id, title: p.title, why: p.why, hits })
  }
  return out
}

/** The licence GitHub recognises in a repo ("MIT"); undefined for none or one it can't name. */
export function spdxOf(meta: { license?: { spdx_id: string } | null }): string | undefined {
  const id = meta.license?.spdx_id
  return id && id !== 'NOASSERTION' ? id : undefined
}

export async function gh<T>(f: typeof fetch, token: string | undefined, path: string, extra: Record<string, string> = {}): Promise<{ status: number; body: T | null }> {
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'User-Agent': USER_AGENT, ...extra }
  if (token) headers.Authorization = `Bearer ${token}`
  let res: Response
  try {
    res = await f(`https://api.github.com${path}`, { headers })
  } catch {
    throw new CheckError("Couldn't reach GitHub.")
  }
  return { status: res.status, body: res.ok ? ((await res.json()) as T) : null }
}

/** The live page's HTML, following redirects; the final address must still be an allowed host. */
export async function fetchSite(f: typeof fetch, url: string): Promise<{ ok: boolean; finalUrl: string; html: string; detail: string }> {
  try {
    const res = await f(url, { redirect: 'follow', headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(15_000) })
    const html = (res.headers.get('content-type') ?? '').includes('html') ? await res.text() : ''
    return { ok: res.ok, finalUrl: res.url || url, html, detail: `answered ${res.status}` }
  } catch {
    return { ok: false, finalUrl: url, html: '', detail: "didn't answer within 15 seconds" }
  }
}

const norm = (s: string) => s.replace(/\r\n/g, '\n').trim()

export async function checkListing(repo: string, url: string, opts: CheckOptions = {}): Promise<CheckResult> {
  const f = opts.fetch ?? fetch
  const items: Item[] = []
  const result: CheckResult = { repo, url, commit: '', defaultBranch: '', items, capabilities: [], outcome: 'fail' }
  const add = (mark: Mark, text: string) => items.push({ mark, text })
  const finish = () => {
    result.outcome = items.some((i) => i.mark === 'fail') ? 'fail' : result.capabilities.length ? 'review' : 'ready'
    return result
  }

  // The address.
  const host = allowedHost(url)
  if (!host.ok) add('fail', host.reason)
  else if (!pagesOwnerMatches(url, repo)) add('fail', `${new URL(url).hostname} is a GitHub Pages site of a different account than ${repo}.`)
  else add('pass', `The site is on ${host.kind === 'github-pages' ? 'GitHub Pages' : 'Cloudflare Pages'}.`)

  // The repo: public, and the commit we check at.
  try {
    const meta = await gh<{ private: boolean; archived: boolean; default_branch: string; html_url: string; full_name: string; license: { spdx_id: string } | null }>(
      f, opts.token, `/repos/${repo}`,
    )
    if (meta.status === 404 || !meta.body) {
      add('fail', `No public repo at github.com/${repo}. It may be private, or the name may be off.`)
      return finish()
    }
    if (meta.body.private) {
      add('fail', `${repo} is private. liftoff lists only apps whose source anyone can read.`)
      return finish()
    }
    result.repo = meta.body.full_name
    result.defaultBranch = meta.body.default_branch
    add('pass', `The repo is public: ${meta.body.html_url}`)
    const owner = result.repo.split('/')[0]
    if (opts.submitter && opts.submitter.toLowerCase() !== owner.toLowerCase()) {
      add('warn', `Submitted by ${opts.submitter}, but the repo belongs to ${owner}. The reviewer confirms they may list it; only the submitter can ask for updates to be verified.`)
    }
    if (meta.body.archived) add('warn', 'The repo is archived (read-only). Fine if the app is finished.')

    const commit = await gh<{ sha: string }>(f, opts.token, `/repos/${result.repo}/commits/${opts.commit ?? meta.body.default_branch}`)
    if (!commit.body) {
      add('fail', opts.commit ? `Commit ${opts.commit} isn't in ${result.repo}.` : `${result.repo} has no commits yet.`)
      return finish()
    }
    result.commit = commit.body.sha
    add('info', `Checked at commit \`${result.commit.slice(0, 7)}\`.`)

    // The files at that commit.
    const tree = await gh<{ tree: { path: string; type: string; size?: number }[]; truncated: boolean }>(
      f, opts.token, `/repos/${result.repo}/git/trees/${result.commit}?recursive=1`,
    )
    const blobs = (tree.body?.tree ?? []).filter((e) => e.type === 'blob')
    const paths = blobs.map((e) => e.path)
    if (tree.body?.truncated) add('warn', 'The repo is very large; only part of its file list could be read.')

    const readme = paths.find((p) => /^readme(\.[a-z]+)?$/i.test(p))
    add(readme ? 'pass' : 'fail', readme ? 'Has a README.' : 'Add a README that says what the app is and how to use it.')
    const license = paths.find((p) => /^(licen[sc]e|copying)(\.[a-z]+)?$/i.test(p))
    const spdx = spdxOf(meta.body)
    if (license && spdx) result.license = spdx
    add(
      license ? 'pass' : 'warn',
      license
        ? `Has a licence file${result.license ? ` (GitHub reads it as ${result.license})` : ''}.`
        : 'No licence file: people can read the code but have no permission to reuse it or help with it. Add an open-source licence if you want contributors.',
    )
    result.contributing = paths.find((p) => /^(\.github\/|docs\/)?contributing(\.[a-z]+)?$/i.test(p))
    add('info', result.contributing ? `Has a contributing guide: \`${result.contributing}\`.` : 'No contributing guide (CONTRIBUTING.md). Optional, but it helps if you are looking for help.')

    const toRead = blobs
      .filter((e) => TEXT_FILE.test(e.path) && !SKIP.test(e.path) && (e.size ?? 0) <= MAX_FILE_BYTES)
      .sort((a, b) => a.path.split('/').length - b.path.split('/').length)
    const files: Record<string, string> = {}
    // The live site doesn't depend on the files: fetch it while they're read.
    const sitePromise = host.ok ? fetchSite(f, url) : null
    await pool(toRead.slice(0, MAX_FILES), 16, async (e) => {
      try {
        const r = await f(`https://raw.githubusercontent.com/${result.repo}/${result.commit}/${encodePath(e.path)}`)
        if (r.ok) files[e.path] = await r.text()
      } catch {
        // Unread files are reported below through the count.
      }
    })
    const unread = toRead.length - Object.keys(files).length
    if (unread > 0) add('warn', `${unread} text ${unread === 1 ? 'file was' : 'files were'} too many or too large to scan.`)

    // Keys.
    const secrets = findSecrets(files)
    if (secrets.size === 0) add('pass', 'No key-shaped strings found in the code.')
    for (const [name, where] of secrets) {
      add('fail', `Looks like ${name} in ${where.map((p) => `\`${p}\``).join(', ')}. Anyone can copy it from a public repo: revoke it at the provider, then remove it from the code.`)
    }

    // The live site.
    const siteHost = new URL(url).hostname.toLowerCase()
    if (sitePromise) {
      const site = await sitePromise
      const finalHost = allowedHost(site.finalUrl)
      if (!site.ok) add('fail', `The site ${site.detail}.`)
      else if (!finalHost.ok) add('fail', `The site sends visitors on to ${new URL(site.finalUrl).hostname}, which isn't an allowed host.`)
      else {
        add('pass', 'The site is live.')
        // Plain sites served straight from the repo should match it exactly; built sites won't.
        const sources = paths.filter((p) => /(^|\/)index\.html?$/i.test(p)).map((p) => files[p]).filter(Boolean)
        if (site.html && sources.some((s) => norm(s) === norm(site.html))) add('pass', "The live page's HTML matches the repo at this commit.")
        else add('info', "The live page's HTML isn't identical to a file in the repo (normal for built apps); the reviewer compares them.")
      }
      result.capabilities = findCapabilities(files, siteHost)
    }

    // A preview image: one named preview/screenshot/og-image, shallowest first.
    const preview = blobs
      .filter((e) => /(^|\/)(preview|screenshot|og-image|social)[^/]*\.(png|jpe?g|webp)$/i.test(e.path) && !SKIP.test(e.path) && (e.size ?? 0) < 2_000_000)
      .sort((a, b) => a.path.split('/').length - b.path.split('/').length || a.path.localeCompare(b.path))[0]
    if (preview) {
      result.preview = `https://raw.githubusercontent.com/${result.repo}/${result.commit}/${encodePath(preview.path)}`
      add('pass', `Preview image: \`${preview.path}\`.`)
    } else add('info', 'No preview image found (name one preview.png, screenshot.png or og-image.jpg to have it shown).')
  } catch (e) {
    if (!(e instanceof CheckError)) throw e
    add('fail', e.message)
  }
  return finish()
}

/** For any repo- or submitter-supplied text that goes into a bot comment. */
export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/`/g, '&#96;').replace(/\[/g, '&#91;').replace(/\]/g, '&#93;')
}

/** First line of every check comment; the check workflow finds its comment to update by it. */
export const CHECK_MARKER = '<!-- liftoff-check -->'

/** The check comment when the form itself is wrong and nothing could be checked. */
export function formProblemMarkdown(errors: string[]): string {
  return [CHECK_MARKER, '## liftoff listing check', '', '❌ The form needs fixing before the check can run:', '', ...errors.map((e) => `- ${escapeHtml(e)}`), '', 'Edit the issue to fix it; the check runs again on every edit.'].join('\n')
}

const MARK: Record<Mark, string> = { pass: '✅', fail: '❌', warn: '⚠️', info: 'ℹ️' }

/** The bot's issue comment. Its first line is the marker the workflows find it by; the second names the commit. */
export function toMarkdown(r: CheckResult, submission = ''): string {
  const lines = [CHECK_MARKER, `<!-- liftoff-commit:${r.commit} -->`, '## liftoff listing check', '']
  for (const i of r.items) lines.push(`${MARK[i.mark]} ${i.text}`)
  if (submission) lines.push(submission)
  if (r.capabilities.length) {
    lines.push('', '### Needs a person to look', '')
    for (const c of r.capabilities) {
      lines.push(`#### ${c.title} (\`${c.id}\`)`, '', c.why, '')
      for (const h of c.hits) {
        // Snippets are the repo's own text: escaped, so they can't hide or fake parts of this comment.
        lines.push(`- [\`${escapeHtml(h.path)}:${h.line}\`](https://github.com/${r.repo}/blob/${r.commit}/${encodePath(h.path)}#L${h.line})`, `  <pre>${escapeHtml(h.snippet)}</pre>`)
      }
      lines.push('')
    }
  }
  lines.push('')
  if (r.outcome === 'fail') lines.push('**Not ready yet.** Fix the ❌ items, push, and edit this issue (any small edit) to run the check again.')
  else if (r.outcome === 'review') lines.push('**Ready for review.** No change is necessarily needed: a maintainer looks at the items above before listing it.')
  else lines.push('**Ready for review.** Nothing was flagged; a maintainer still looks before listing it.')
  lines.push('', '_This check spots documented patterns only. It is not a security audit, certification, warranty, or endorsement._')
  return lines.join('\n')
}
