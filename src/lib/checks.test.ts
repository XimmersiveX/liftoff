import { describe, expect, it } from 'vitest'
import { check, detectStack, findSecrets } from './checks'
import { resolvePath } from './paths'
import { parseRepoUrl, pickFilesToRead } from './github'
import type { RepoSnapshot } from './types'

// Fake keys are assembled at run time so this file never holds a key-shaped string.
const fake = (prefix: string, n: number, ch = 'a') => prefix + ch.repeat(n)

function snap(files: Record<string, string>, extraPaths: string[] = []): RepoSnapshot {
  const paths = [...Object.keys(files), ...extraPaths]
  return { owner: 'o', repo: 'r', paths, sizes: Object.fromEntries(paths.map((p) => [p, 100])), files, unread: 0, truncated: false }
}

const vitePkg = (extra: object = {}) =>
  JSON.stringify({ scripts: { dev: 'vite', build: 'vite build' }, dependencies: { react: '19', 'react-dom': '19' }, devDependencies: { vite: '8' }, ...extra })

describe('parseRepoUrl', () => {
  it.each([
    ['owner/repo', 'owner', 'repo'],
    ['https://github.com/owner/repo', 'owner', 'repo'],
    ['https://github.com/owner/repo.git', 'owner', 'repo'],
    ['github.com/owner/my-app/tree/main/src', 'owner', 'my-app'],
    ['git@github.com:owner/repo.git', 'owner', 'repo'],
    ['  https://www.github.com/owner/repo?tab=readme  ', 'owner', 'repo'],
  ])('%s', (input, owner, repo) => {
    expect(parseRepoUrl(input)).toEqual({ owner, repo })
  })
  it.each(['', 'owner', 'https://gitlab.com', 'not a url at all'])('rejects %j', (input) => {
    expect(parseRepoUrl(input)).toBeNull()
  })
})

describe('pickFilesToRead', () => {
  it('skips node_modules and big files, reads config first', () => {
    const paths = ['src/App.jsx', 'node_modules/x/index.js', 'package.json', 'big.js']
    const picked = pickFilesToRead(paths, { 'src/App.jsx': 10, 'node_modules/x/index.js': 10, 'package.json': 10, 'big.js': 900_000 })
    expect(picked).toEqual({ read: ['package.json', 'src/App.jsx'], unread: 0 })
  })
  it('counts what the cap leaves out', () => {
    const paths = ['a.js', 'b.js', 'c.js']
    expect(pickFilesToRead(paths, { 'a.js': 1, 'b.js': 1, 'c.js': 1 }, 2).unread).toBe(1)
  })
})

describe('detectStack', () => {
  it('finds a Vite + React app in a subfolder, with its env vars', () => {
    const s = detectStack(
      snap({
        'frontend/package.json': vitePkg({ dependencies: { react: '19', '@supabase/supabase-js': '2', 'react-router-dom': '7' } }),
        'frontend/src/db.js': 'createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)',
      }),
    )
    expect(s).toMatchObject({ kind: 'vite-react', root: 'frontend', supported: true, usesSupabase: true, usesRouter: true, outDir: 'dist' })
    expect(s.envVars).toEqual(['VITE_SUPABASE_ANON_KEY', 'VITE_SUPABASE_URL'])
  })
  it('reads a custom outDir', () => {
    const s = detectStack(snap({ 'package.json': vitePkg(), 'vite.config.js': "export default { build: { outDir: './build' } }" }))
    expect(s.outDir).toBe('build')
  })
  it('a plain site is static', () => {
    expect(detectStack(snap({ 'index.html': '<h1>hi</h1>', 'style.css': '' })).kind).toBe('static')
  })
  it('a plain site with a dev-only package.json is still static', () => {
    expect(detectStack(snap({ 'index.html': '', 'package.json': JSON.stringify({ devDependencies: { prettier: '3' } }) })).kind).toBe('static')
  })
  it('a top-level site beats a package.json in a side folder', () => {
    expect(detectStack(snap({ 'index.html': '', 'tools/package.json': JSON.stringify({ dependencies: { express: '5' } }) }))).toMatchObject({ kind: 'static', root: '' })
  })
  it('recognises what this version does not support yet', () => {
    expect(detectStack(snap({ 'package.json': JSON.stringify({ dependencies: { next: '16' } }) })).kind).toBe('nextjs')
    expect(detectStack(snap({ 'requirements.txt': 'flask' })).kind).toBe('python')
    expect(detectStack(snap({ 'README.md': '' })).supported).toBe(false)
  })
})

describe('findSecrets', () => {
  it('finds real-shaped keys and names them', () => {
    const found = findSecrets({
      'a.js': `const k = "${fake('sk-ant-api03-', 60)}"`,
      'b.js': `const k = "${fake('sk-proj-', 60)}"`,
      'c.js': `const k = "${fake('AIza', 35, 'B')}"`,
    })
    expect([...found.keys()].sort()).toEqual(['a Google API key', 'an Anthropic API key', 'an OpenAI API key'])
  })
  it('does not mistake class names or publishable keys for secrets', () => {
    const found = findSecrets({
      'a.css': '.task-list-item-container-wrapper-with-a-long-name-here-and-more { }',
      'b.js': `const stripe = Stripe("${fake('pk_live_', 30)}")`,
    })
    expect(found.size).toBe(0)
  })
  it('tells the Supabase service_role key from the anon key', () => {
    const jwt = (role: string) => `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ role, iss: 'supabase' })).replace(/=+$/, '')}.${fake('', 30, 's')}`
    expect(findSecrets({ 'a.js': jwt('anon') }).size).toBe(0)
    expect([...findSecrets({ 'a.js': jwt('service_role') }).keys()]).toEqual(['a Supabase service_role key'])
  })
  it('leaves Firebase web configs alone', () => {
    expect(findSecrets({ 'firebase.js': `const firebaseConfig = { apiKey: "${fake('AIza', 35, 'B')}" }` }).size).toBe(0)
  })
  it('ignores package-lock.json', () => {
    expect(findSecrets({ 'package-lock.json': fake('sk-proj-', 60) }).size).toBe(0)
  })
})

describe('runChecks', () => {
  const ids = (s: RepoSnapshot) => check(s).findings.map((f) => f.id)

  it('a clean Vite app has no findings', () => {
    expect(ids(snap({ 'package.json': vitePkg(), '.gitignore': 'node_modules', 'src/main.jsx': '' }, ['package-lock.json']))).toEqual([])
  })
  it('flags the common beginner mistakes, blockers first', () => {
    const found = ids(
      snap(
        {
          'package.json': JSON.stringify({ dependencies: { react: '19' }, devDependencies: { vite: '8' } }),
          'src/api.js': `fetch("http://localhost:3000/api"); const key = import.meta.env.VITE_OPENAI_KEY`,
        },
        ['.env', '.env.example', '.env.production.local', 'node_modules/react/index.js'],
      ),
    )
    expect(found).toEqual(['vite-secret-env', 'env-committed', 'no-build-script', 'node-modules', 'no-gitignore', 'localhost', 'no-lockfile'])
  })
  it('leaves localhost alone in dev config and tests', () => {
    const found = ids(snap({ 'index.html': '', 'vite.config.js': "proxy: { '/api': 'http://localhost:3000' }", 'src/app.test.js': 'fetch("http://localhost:5173")' }))
    expect(found).not.toContain('localhost')
  })
  it('catches links whose capital letters differ from the file', () => {
    const r = check(snap({ 'index.html': '<img src="images/Logo.PNG"><link href="./style.css">', 'style.css': '' }, ['images/logo.png']))
    const f = r.findings.find((x) => x.id === 'case-mismatch')
    expect(f?.files).toEqual(['index.html links to "images/Logo.PNG" but the file is "logo.png"'])
  })
  it('catches paths to files on the builder\'s own computer', () => {
    expect(ids(snap({ 'index.html': '<img src="C:\\Users\\sam\\Desktop\\cat.jpg">' }))).toContain('local-paths')
    expect(ids(snap({ 'index.html': '<img src="file:///home/sam/cat.jpg">' }))).toContain('local-paths')
  })
  it('reminds Supabase users about Row Level Security', () => {
    expect(ids(snap({ 'package.json': vitePkg({ dependencies: { react: '19', '@supabase/supabase-js': '2' } }) }, ['package-lock.json', '.gitignore']))).toEqual(['supabase-rls'])
  })
})

describe('resolvePath', () => {
  it('resolves relative links and refuses to climb out', () => {
    expect(resolvePath('site/pages', '../img/a.png')).toBe('site/img/a.png')
    expect(resolvePath('', './a%20b.png')).toBe('a b.png')
    expect(resolvePath('', '../a.png')).toBeNull()
  })
})
