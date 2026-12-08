export interface RepoSnapshot {
  owner: string
  repo: string
  /** Every file path in the repo. */
  paths: string[]
  /** Size in bytes by path. */
  sizes: Record<string, number>
  /** Contents of the files the checks read (config and source, capped). */
  files: Record<string, string>
  /** Code files the checks would have read but skipped because of the cap. */
  unread: number
  /** GitHub cut the file list short (very large repos). */
  truncated: boolean
}

export type StackKind = 'static' | 'vite-react' | 'nextjs' | 'python' | 'node' | 'unknown'

export interface Stack {
  kind: StackKind
  /** Folder the app lives in, '' for the repo's top level. */
  root: string
  /** Shown to the user, e.g. "Vite + React". */
  label: string
  /** For sentences and prompts: "My {noun} ...", e.g. "Vite + React app". */
  noun: string
  /** Supported by the launch plans in this version. */
  supported: boolean
  usesSupabase: boolean
  usesRouter: boolean
  /** Vite's output folder, relative to root. */
  outDir: string
  /** VITE_ variables the code reads; they need setting on the host. */
  envVars: string[]
}

export type Severity = 'blocker' | 'warning' | 'tip'

export interface Finding {
  id: string
  severity: Severity
  title: string
  /** Plain words: what's wrong and why it matters online. */
  detail: string
  files: string[]
  /** Ready to paste into the user's own AI assistant. */
  prompt?: string
}

export interface Report {
  stack: Stack
  findings: Finding[]
}
