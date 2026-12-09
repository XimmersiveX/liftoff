// Reads the GitHub issue forms in .github/ISSUE_TEMPLATE/. GitHub renders a submitted form as
// "### <label>\n\n<value>" sections; an empty optional field is "_No response_".

import { CATEGORIES, LIMITS, type Category } from '../../shared/listing.ts'

export function parseIssueForm(body: string): Record<string, string> {
  const out: Record<string, string> = {}
  const parts = body.replace(/\r\n/g, '\n').split(/^### /m).slice(1)
  for (const part of parts) {
    const nl = part.indexOf('\n')
    const label = (nl === -1 ? part : part.slice(0, nl)).trim()
    const value = (nl === -1 ? '' : part.slice(nl + 1)).trim()
    out[label] = value === '_No response_' ? '' : value
  }
  return out
}

/** The labels in listing.yml; keep them in step with the form. */
export const LABELS = {
  name: 'App name',
  tagline: 'One line about it',
  description: 'Description',
  category: 'Category',
  url: 'Live site',
  repo: 'Repository',
  listing: 'Listing id',
} as const

export interface Submission {
  name: string
  tagline: string
  description: string
  category: Category
  url: string
  repo: string
}

/** Pull "owner/name" out of whatever was typed: a github.com URL, with or without .git. */
export function normaliseRepo(input: string): string | null {
  const s = input.trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').split(/[?#\s]/)[0].replace(/\.git$/i, '').replace(/\/+$/, '')
  const parts = s.split('/')
  if (parts.length !== 2 || !parts.every((p) => /^[A-Za-z0-9_.-]+$/.test(p))) return null
  return parts.join('/')
}

/** The submission, or what's wrong with the form, in plain words. */
export function readSubmission(body: string): { ok: true; value: Submission } | { ok: false; errors: string[] } {
  const f = parseIssueForm(body)
  const errors: string[] = []
  const get = (k: keyof typeof LABELS) => (f[LABELS[k]] ?? '').trim()
  const repo = normaliseRepo(get('repo'))
  if (!repo) errors.push(`"${LABELS.repo}" should look like github.com/your-name/your-app.`)
  const category = get('category').toLowerCase() as Category
  if (!CATEGORIES.includes(category)) errors.push(`"${LABELS.category}" should be one of: ${CATEGORIES.join(', ')}.`)
  for (const k of ['name', 'tagline', 'description', 'url'] as const) if (!get(k)) errors.push(`"${LABELS[k]}" is empty.`)
  for (const k of ['name', 'tagline', 'description'] as const) {
    if (get(k).length > LIMITS[k]) errors.push(`"${LABELS[k]}" is ${get(k).length} characters; the most is ${LIMITS[k]}.`)
  }
  if (errors.length) return { ok: false, errors }
  return {
    ok: true,
    value: { name: get('name'), tagline: get('tagline'), description: get('description'), category, url: get('url'), repo: repo! },
  }
}

/** A listing id from the app name: lowercase, dashes, at most 40 characters. */
export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
      .replace(/-+$/, '') || 'app'
  )
}
