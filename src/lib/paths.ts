// Path helpers and file-kind patterns shared by the reader (github.ts) and the checks (checks.ts),
// so both agree on what a folder, a depth and a code file are.

export const dirOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '')
export const baseName = (p: string) => p.slice(p.lastIndexOf('/') + 1)
export const depth = (p: string) => p.split('/').length
export const join = (root: string, p: string) => (root ? `${root}/${p}` : p)
export const isUnder = (root: string, p: string) => !root || p.startsWith(`${root}/`)

/** Folders that are never the user's own source. */
export const SKIP_DIRS = /(^|\/)(node_modules|dist|build|\.git|\.next|vendor|coverage)\//
export const NODE_MODULES = /(^|\/)node_modules\//

/** Code that can end up in the browser (markup and scripts). */
export const CODE_FILE = /\.(html?|js|jsx|ts|tsx|mjs|cjs|vue|svelte)$/i
/** Files the reader fetches: code plus stylesheets. */
export const SOURCE_FILE = /\.(html?|js|jsx|ts|tsx|mjs|cjs|vue|svelte|css)$/i
/** Files that only run on the builder's computer, where localhost and local paths are expected. */
export const DEV_ONLY = /(^|\/)(vite|vitest|playwright|cypress|jest|webpack)\.config\.|\.(test|spec)\.[a-z]+$|(^|\/)(__tests__|tests?|e2e|cypress)\//

/** The least deeply nested path matching re, or undefined. */
export function shallowest(paths: string[], re: RegExp): string | undefined {
  let best: string | undefined
  let bestDepth = Infinity
  for (const p of paths) {
    if (!re.test(p)) continue
    const d = depth(p)
    if (d < bestDepth) [best, bestDepth] = [p, d]
  }
  return best
}

/** Resolves "../img/a.png" against "site/pages"; null when it climbs out of the repo. */
export function resolvePath(fromDir: string, ref: string): string | null {
  const parts = fromDir ? fromDir.split('/') : []
  for (const seg of ref.split('/')) {
    if (seg === '' || seg === '.') continue
    if (seg === '..') {
      if (!parts.length) return null
      parts.pop()
    } else {
      try {
        parts.push(decodeURIComponent(seg))
      } catch {
        parts.push(seg)
      }
    }
  }
  return parts.join('/')
}
