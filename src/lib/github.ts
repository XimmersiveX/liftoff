// Reads a public GitHub repo from the visitor's browser: one API call for the file list, then the files
// that matter straight from raw.githubusercontent.com (which doesn't count against the API limit).
// Nothing is sent anywhere else and nothing is stored.

import { depth, SKIP_DIRS, SOURCE_FILE } from './paths'
import type { RepoSnapshot } from './types'

export interface RepoRef {
  owner: string
  repo: string
}

/** Accepts "owner/repo", github.com URLs (with .git, /tree/..., query strings) and git@ addresses. */
export function parseRepoUrl(input: string): RepoRef | null {
  let s = input.trim()
  if (!s) return null
  s = s.replace(/^git@github\.com:/i, 'github.com/')
  s = s.replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '')
  s = s.split(/[?#]/)[0]
  const [owner, rawRepo] = s.split('/')
  const repo = rawRepo?.replace(/\.git$/i, '')
  const name = /^[A-Za-z0-9_.-]+$/
  if (!owner || !repo || !name.test(owner) || !name.test(repo)) return null
  return { owner, repo }
}

const ALWAYS_READ = /(^|\/)(package\.json|vite\.config\.(js|ts|mjs|cjs)|\.gitignore|netlify\.toml|vercel\.json)$/

/** The files the checks read, small and capped, config files first; `unread` counts what the cap left out. */
export function pickFilesToRead(paths: string[], sizes: Record<string, number>, max = 80): { read: string[]; unread: number } {
  const usable = paths.filter((p) => !SKIP_DIRS.test(p) && (sizes[p] ?? 0) <= 200_000)
  const config = usable.filter((p) => ALWAYS_READ.test(p))
  const source = usable
    .filter((p) => SOURCE_FILE.test(p) && !ALWAYS_READ.test(p) && !/\.min\.(js|css)$/.test(p))
    .map((p) => [p, depth(p)] as const)
    .sort((a, b) => a[1] - b[1])
    .map(([p]) => p)
  const all = [...config, ...source]
  return { read: all.slice(0, max), unread: Math.max(0, all.length - max) }
}

/** A failure whose message is written for the visitor. */
export class RepoError extends Error {}

export const repoSlug = (ref: RepoRef) => `${ref.owner}/${ref.repo}`

interface TreeEntry {
  path: string
  type: 'blob' | 'tree' | 'commit'
  size?: number
}

export async function readRepo(ref: RepoRef, signal?: AbortSignal, fetchFn: typeof fetch = fetch): Promise<RepoSnapshot> {
  const base = `${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}`
  let res: Response
  try {
    res = await fetchFn(`https://api.github.com/repos/${base}/git/trees/HEAD?recursive=1`, {
      headers: { Accept: 'application/vnd.github+json' },
      signal,
    })
  } catch (e) {
    if (signal?.aborted) throw e
    throw new RepoError("Couldn't reach GitHub. Check your connection and try again.")
  }
  if (res.status === 404) {
    throw new RepoError('No public repo at that address. It may be private, or the name may be off.')
  }
  if (res.status === 409) throw new RepoError('That repo is empty: nothing has been pushed to it yet.')
  if (res.status === 403 || res.status === 429) {
    throw new RepoError('GitHub is limiting requests from your connection for now. Try again in an hour.')
  }
  if (!res.ok) throw new RepoError(`GitHub answered with an error (${res.status}). Try again shortly.`)

  const data = (await res.json()) as { tree: TreeEntry[]; truncated: boolean }
  const blobs = data.tree.filter((e) => e.type === 'blob')
  const paths = blobs.map((e) => e.path)
  const sizes = Object.fromEntries(blobs.map((e) => [e.path, e.size ?? 0]))

  const { read, unread } = pickFilesToRead(paths, sizes)
  const files: Record<string, string> = {}
  await Promise.all(
    read.map(async (path) => {
      try {
        const r = await fetchFn(`https://raw.githubusercontent.com/${base}/HEAD/${path.split('/').map(encodeURIComponent).join('/')}`, { signal })
        if (r.ok) files[path] = await r.text()
      } catch {
        // A file we couldn't read is simply left out of the checks.
      }
    }),
  )

  return { owner: ref.owner, repo: ref.repo, paths, sizes, files, unread, truncated: data.truncated }
}
