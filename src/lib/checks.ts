// The scripted checks: plain text and path patterns over a RepoSnapshot. No AI, no network.
// Each finding says what's wrong in plain words and carries a prompt for the user's own AI.

import { baseName, CODE_FILE, depth, DEV_ONLY, dirOf, isUnder, join, NODE_MODULES, resolvePath, shallowest, SOURCE_FILE } from './paths'
import type { Finding, Report, RepoSnapshot, Stack, StackKind } from './types'

function parseJson(text: string | undefined): Record<string, unknown> | null {
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function deps(pkg: Record<string, unknown> | null): Record<string, string> {
  if (!pkg) return {}
  return { ...(pkg.dependencies as object), ...(pkg.devDependencies as object) } as Record<string, string>
}

// ---------------------------------------------------------------- stack

/** What each kind of project is called, and whether this version has launch plans for it. */
export const STACK_INFO: Record<StackKind, Pick<Stack, 'label' | 'noun' | 'supported'>> = {
  static: { label: 'A plain website (HTML, CSS, JavaScript)', noun: 'plain HTML website', supported: true },
  'vite-react': { label: 'Vite + React', noun: 'Vite + React app', supported: true },
  nextjs: { label: 'Next.js', noun: 'Next.js app', supported: false },
  node: { label: 'A Node.js app', noun: 'Node.js app', supported: false },
  python: { label: 'A Python app', noun: 'Python app', supported: false },
  unknown: { label: 'Not sure yet', noun: 'project', supported: false },
}

const ENV_VAR = /import\.meta\.env\.(VITE_[A-Z0-9_]+)/g

export function detectStack(snap: RepoSnapshot): Stack {
  const { paths, files } = snap
  const visible = paths.filter((p) => !NODE_MODULES.test(p))
  const pkgPath = shallowest(visible, /(^|\/)package\.json$/)
  const htmlPath = shallowest(visible, /(^|\/)index\.html?$/)
  const pyPath = shallowest(visible, /(^|\/)(requirements\.txt|pyproject\.toml)$/)

  const make = (kind: StackKind, root: string, extra: Partial<Stack> = {}): Stack => ({
    kind, root, ...STACK_INFO[kind], usesSupabase: false, usesRouter: false, outDir: 'dist', envVars: [], ...extra,
  })

  // A site whose index.html sits above every package.json is a plain site; the package.json belongs
  // to a tool or a side folder.
  const htmlFirst = htmlPath && pkgPath && depth(htmlPath) < depth(pkgPath)

  if (pkgPath && !htmlFirst) {
    const root = dirOf(pkgPath)
    const pkg = parseJson(files[pkgPath])
    const d = deps(pkg)
    const envVars = new Set<string>()
    for (const [p, t] of Object.entries(files)) if (isUnder(root, p)) for (const m of t.matchAll(ENV_VAR)) envVars.add(m[1])
    const common: Partial<Stack> = {
      usesSupabase: '@supabase/supabase-js' in d,
      usesRouter: 'react-router-dom' in d || 'react-router' in d || '@tanstack/react-router' in d,
      envVars: [...envVars].sort(),
    }
    if ('next' in d) return make('nextjs', root, common)
    if ('vite' in d && ('react' in d || 'react-dom' in d)) {
      const cfg = Object.entries(files).find(([p]) => p.startsWith(join(root, 'vite.config.')))?.[1] ?? ''
      const outDir = /outDir\s*:\s*['"`]([^'"`]+)['"`]/.exec(cfg)?.[1] ?? 'dist'
      return make('vite-react', root, { ...common, outDir: outDir.replace(/^\.\//, '') })
    }
    // A package.json only for dev tools (prettier, a formatter) over a plain site is still a static site.
    const hasBuild = typeof (pkg?.scripts as Record<string, string> | undefined)?.build === 'string'
    const rootHtml = htmlPath && dirOf(htmlPath) === root
    if (rootHtml && !hasBuild && !('express' in d)) return make('static', root, { ...common, outDir: '.' })
    return make('node', root, common)
  }
  if (htmlPath) return make('static', dirOf(htmlPath), { outDir: '.' })
  if (pyPath) return make('python', dirOf(pyPath))
  return make('unknown', '')
}

// ---------------------------------------------------------------- secrets

interface SecretPattern {
  name: string
  re: RegExp
  /** Skip the file when this matches too: the key is public by design there. */
  unless?: RegExp
}

// Keys that must never be in code a browser can see. Publishable keys (Stripe pk_, Supabase anon) are fine.
const SECRET_PATTERNS: SecretPattern[] = [
  // \b keeps "task-list-..." and similar class names from matching.
  { name: 'an Anthropic API key', re: /\bsk-ant-[A-Za-z0-9_-]{40,}/ },
  { name: 'an OpenAI API key', re: /\bsk-(?:proj-[A-Za-z0-9_-]{40,}|[A-Za-z0-9]{40,})/ },
  { name: 'a Stripe secret key', re: /(sk|rk)_live_[A-Za-z0-9]{16,}/ },
  { name: 'an AWS access key', re: /AKIA[0-9A-Z]{16}/ },
  { name: 'a GitHub token', re: /(ghp|gho|ghu|ghs|github_pat)_[A-Za-z0-9_]{20,}/ },
  // Firebase web configs carry a Google API key that is meant to be public.
  { name: 'a Google API key', re: /AIza[0-9A-Za-z_-]{35}/, unless: /firebase|apiKey\s*:/i },
  { name: 'a Slack token', re: /xox[baprs]-[A-Za-z0-9-]{10,}/ },
]

function base64UrlDecode(s: string): string {
  try {
    return atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '='))
  } catch {
    return ''
  }
}

/** Supabase's service_role key is a JWT whose payload says role "service_role": full database access. */
function hasSupabaseServiceKey(text: string): boolean {
  for (const m of text.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g)) {
    if (/"role"\s*:\s*"service_role"/.test(base64UrlDecode(m[1]))) return true
  }
  return false
}

export function findSecrets(files: Record<string, string>): Map<string, string[]> {
  const found = new Map<string, string[]>()
  const add = (name: string, path: string) => found.set(name, [...(found.get(name) ?? []), path])
  for (const [path, text] of Object.entries(files)) {
    if (/(^|\/)package(-lock)?\.json$/.test(path)) continue
    for (const { name, re, unless } of SECRET_PATTERNS) if (re.test(text) && !unless?.test(text)) add(name, path)
    if (hasSupabaseServiceKey(text)) add('a Supabase service_role key', path)
  }
  return found
}

// ---------------------------------------------------------------- checks

const LOCALHOST = /https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/
const LOCAL_PATH = /(file:\/\/\/|["'(][A-Za-z]:\\\\?Users\\|["'(]\/(Users|home)\/[^/"']+\/)/
const LINK = /(?:src|href)\s*=\s*["']([^"'#?:]+)["']|url\(\s*["']?([^"')#?:]+)["']?\s*\)|from\s+["'](\.{1,2}\/[^"']+)["']/g

export function runChecks(snap: RepoSnapshot, stack: Stack = detectStack(snap)): Finding[] {
  const { paths, files, sizes } = snap
  const out: Finding[] = []
  const exact = new Set(paths)
  // The app's own files that go online: under its folder, not tests or dev config.
  const shipped = Object.entries(files).filter(([p]) => isUnder(stack.root, p) && SOURCE_FILE.test(p) && !DEV_ONLY.test(p))
  const codeMatching = (re: RegExp) => shipped.filter(([p, t]) => CODE_FILE.test(p) && re.test(t)).map(([p]) => p)

  // Secrets written into the code.
  for (const [name, where] of findSecrets(files)) {
    out.push({
      id: `secret:${name}`,
      severity: 'blocker',
      title: `Your code contains ${name}`,
      detail:
        "Anyone who opens your site or your repo can read it and run up charges or reach your data on your account. Because it's already on GitHub, treat it as leaked: make a new key at the provider and delete the old one, then keep the new one out of the code.",
      files: where,
      prompt: `My project has ${name} written directly in ${where.join(', ')}. It's already been pushed to a public GitHub repo, so I'll replace the key at the provider. Help me: 1) remove the key from the code, 2) explain where a secret like this can live safely for my ${stack.noun}, since anything in browser code is public, and 3) set that up step by step.`,
    })
  }

  // Secret-looking VITE_ variables: Vite puts every VITE_ value into the public JavaScript.
  if (stack.kind === 'vite-react') {
    const risky = stack.envVars.filter((v) => /(SECRET|PRIVATE|SERVICE_ROLE|OPENAI|ANTHROPIC|CLAUDE|GEMINI|STRIPE_SECRET|PASSWORD)/.test(v))
    if (risky.length) {
      out.push({
        id: 'vite-secret-env',
        severity: 'blocker',
        title: 'A secret is set up to ship to every visitor',
        detail: `Vite copies every variable starting with VITE_ into the JavaScript your visitors download, so ${risky.join(', ')} would be readable by anyone. Keys like these need to live on a server (a small serverless function works), not in the browser.`,
        files: [],
        prompt: `My Vite + React app reads ${risky.join(', ')} through import.meta.env. I've learned VITE_ variables end up public in the browser bundle. Help me move the calls that need ${risky.length > 1 ? 'these keys' : 'this key'} into a small serverless function on my host, so the key stays private, and change my app to call that function instead.`,
      })
    }
  }

  // Committed env files.
  const envFiles = paths.filter((p) => /(^|\/)\.env(\.[\w-]+)*$/i.test(p) && !/\.(example|sample|template)$/i.test(p))
  if (envFiles.length) {
    out.push({
      id: 'env-committed',
      severity: 'blocker',
      title: 'Your .env file is on GitHub',
      detail:
        ".env files usually hold passwords and keys, and yours is public. Replace any real keys in it at their providers, then remove the file from the repo and list it in .gitignore so it can't come back.",
      files: envFiles,
      prompt: `My repo has ${envFiles.join(', ')} committed to GitHub. Help me remove ${envFiles.length > 1 ? 'them' : 'it'} from the repo without deleting my local copy, add .env files to .gitignore, and make a .env.example with the same variable names but no real values. Then list which keys in it I should replace at their providers.`,
    })
  }

  // Committed node_modules / build output.
  if (paths.some((p) => NODE_MODULES.test(p))) {
    out.push({
      id: 'node-modules',
      severity: 'warning',
      title: 'The node_modules folder is in your repo',
      detail:
        "That folder is thousands of downloaded files your host rebuilds by itself. Keeping it in the repo makes uploads slow and can break the build when your computer and the host differ.",
      files: [],
      prompt: 'My GitHub repo has the node_modules folder committed. Help me remove it from the repo (keeping it on my computer) and add it to .gitignore so it stays out.',
    })
  }

  // .gitignore.
  if (stack.kind !== 'static' && !exact.has(join(stack.root, '.gitignore')) && !exact.has('.gitignore')) {
    out.push({
      id: 'no-gitignore',
      severity: 'warning',
      title: 'No .gitignore file',
      detail: 'A .gitignore tells git which files to leave out (secrets, downloaded packages, build output). Without one, those tend to end up on GitHub by accident.',
      files: [],
      prompt: `My ${stack.noun} has no .gitignore. Write one that fits it (it should cover node_modules, build output, .env files and editor/OS files) and tell me where to put it.`,
    })
  }

  // localhost addresses in code that will run online.
  const localhost = codeMatching(LOCALHOST)
  if (localhost.length) {
    out.push({
      id: 'localhost',
      severity: 'warning',
      title: 'Your code points at localhost',
      detail:
        "localhost means \"this computer\". Online, each visitor's browser would look on their own computer and find nothing, so whatever that address serves (usually an API or a database) won't load.",
      files: localhost,
      prompt: `My code in ${localhost.join(', ')} uses a localhost address. Explain what that address is for in my project, and help me change it so it works once the site is online (for example a setting that's localhost on my computer and the real address in production).`,
    })
  }

  // Local file paths baked into the code.
  const localPaths = codeMatching(LOCAL_PATH)
  if (localPaths.length) {
    out.push({
      id: 'local-paths',
      severity: 'blocker',
      title: 'Your code links to files on your own computer',
      detail: "Paths like C:\\Users\\... or /Users/... only exist on your machine. Online those images, scripts or pages won't load.",
      files: localPaths,
      prompt: `My code in ${localPaths.join(', ')} uses paths to files on my own computer (like C:\\Users\\... or file:///). Help me copy those files into the project and change the links to relative paths so they work online.`,
    })
  }

  // Links whose letter case doesn't match the file: fine on Windows and Mac, broken on the host's Linux.
  const lower = new Map(paths.map((p) => [p.toLowerCase(), p]))
  const caseMisses: string[] = []
  for (const [p, t] of shipped) {
    for (const m of t.matchAll(LINK)) {
      const ref = (m[1] ?? m[2] ?? m[3]).trim()
      if (!ref || ref.startsWith('/') || ref.startsWith('//')) continue
      const resolved = resolvePath(dirOf(p), ref)
      if (!resolved || exact.has(resolved)) continue
      const hit = lower.get(resolved.toLowerCase())
      if (hit) caseMisses.push(`${p} links to "${ref}" but the file is "${baseName(hit)}"`)
    }
  }
  if (caseMisses.length) {
    out.push({
      id: 'case-mismatch',
      severity: 'blocker',
      title: "Some links don't match their file names' capital letters",
      detail:
        "Windows and Mac treat Logo.png and logo.png as the same file; the servers your site will run on don't. These links work on your computer and break online.",
      files: caseMisses,
      prompt: `These links in my project don't match the file names' capital letters, which breaks on Linux web hosts:\n${caseMisses.map((s) => `- ${s}`).join('\n')}\nFix each link so the case matches the actual file name exactly.`,
    })
  }

  // Vite + React specifics.
  if (stack.kind === 'vite-react') {
    const pkgPath = join(stack.root, 'package.json')
    const pkg = parseJson(files[pkgPath])
    const scripts = (pkg?.scripts ?? {}) as Record<string, string>
    if (!scripts.build) {
      out.push({
        id: 'no-build-script',
        severity: 'blocker',
        title: 'No build command in package.json',
        detail: 'Hosts turn a Vite project into a website by running "npm run build". Yours has no build script, so the host has nothing to run.',
        files: [pkgPath],
        prompt: 'My Vite + React project has no "build" script in package.json. Add the standard one, then run it and help me fix any errors it shows.',
      })
    }
    const lock = ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lockb', 'bun.lock'].some((l) => exact.has(join(stack.root, l)))
    if (!lock) {
      out.push({
        id: 'no-lockfile',
        severity: 'warning',
        title: 'No lock file',
        detail:
          "A lock file (package-lock.json) records the exact versions of everything you installed. Without it the host may install newer versions than you tested with, and the build can break for no visible reason.",
        files: [],
        prompt: 'My project has no package-lock.json in the repo. Help me make sure it exists and gets committed, and tell me if anything in my .gitignore is keeping it out.',
      })
    }
  }

  // Static sites: the host serves index.html as the home page.
  const htm = join(stack.root, 'index.htm')
  if (stack.kind === 'static' && !exact.has(join(stack.root, 'index.html')) && exact.has(htm)) {
    out.push({
      id: 'index-htm',
      severity: 'tip',
      title: 'Your home page is index.htm',
      detail: 'Most hosts look for index.html first. index.htm usually works too, but renaming it removes any doubt.',
      files: [htm],
    })
  }

  // Huge files.
  const huge = paths.filter((p) => (sizes[p] ?? 0) > 25 * 1024 * 1024)
  if (huge.length) {
    out.push({
      id: 'huge-files',
      severity: 'warning',
      title: 'Some files are over 25 MB',
      detail: "Several hosts refuse single files this big, and visitors would wait a long time for them. Videos and large images belong on a service made for them, or compressed.",
      files: huge,
      prompt: `These files in my site are over 25 MB: ${huge.join(', ')}. Help me shrink them (compress, resize, or move videos to a video host) and update the links.`,
    })
  }

  // Supabase: the anon key is meant to be public, so the database rules are what protect the data.
  if (stack.usesSupabase) {
    out.push({
      id: 'supabase-rls',
      severity: 'tip',
      title: 'Uses Supabase: check your Row Level Security',
      detail:
        "Your Supabase anon key will be public once the site is online; that's how Supabase is designed. What keeps your data safe is Row Level Security on every table. Without it, anyone can read or change your whole database.",
      files: [],
      prompt: 'My app uses Supabase from the browser. Walk me through checking that Row Level Security is turned on for every table, and help me write policies so each user can only read and change their own rows.',
    })
  }

  if (snap.unread > 0) {
    out.push({
      id: 'unread',
      severity: 'tip',
      title: `${snap.unread} files weren't checked`,
      detail: `Your project is bigger than liftoff reads in one go, so ${snap.unread} of its code files were skipped. Anything above applies; there may be more in the files we didn't read.`,
      files: [],
    })
  }

  if (snap.truncated) {
    out.push({
      id: 'truncated',
      severity: 'tip',
      title: 'Very large repo: only part of it was checked',
      detail: "GitHub only gave us part of the file list, so some files weren't checked.",
      files: [],
    })
  }

  const rank = { blocker: 0, warning: 1, tip: 2 }
  return out.sort((a, b) => rank[a.severity] - rank[b.severity])
}

export function check(snap: RepoSnapshot): Report {
  const stack = detectStack(snap)
  return { stack, findings: runChecks(snap, stack) }
}
