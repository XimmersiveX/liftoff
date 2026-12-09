// Key-shaped strings that must never be in code a browser can see. Publishable keys (Stripe pk_,
// Supabase anon, Firebase web config) are public by design and not flagged.

interface SecretPattern {
  name: string
  re: RegExp
  /** Skip the file when this matches too: the key is public by design there. */
  unless?: RegExp
}

const SECRET_PATTERNS: SecretPattern[] = [
  // \b keeps "task-list-..." and similar class names from matching.
  { name: 'an Anthropic API key', re: /\bsk-ant-[A-Za-z0-9_-]{40,}/ },
  { name: 'an OpenAI API key', re: /\bsk-(?:proj-[A-Za-z0-9_-]{40,}|[A-Za-z0-9]{40,})/ },
  { name: 'a Stripe secret key', re: /(sk|rk)_live_[A-Za-z0-9]{16,}/ },
  { name: 'an AWS access key', re: /AKIA[0-9A-Z]{16}/ },
  { name: 'a GitHub token', re: /(ghp|gho|ghu|ghs|github_pat)_[A-Za-z0-9_]{20,}/ },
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

/** Kind of key → the files it was found in. */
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
