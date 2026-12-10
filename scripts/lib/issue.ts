// Reads the GitHub issue forms in .github/ISSUE_TEMPLATE/. GitHub renders a submitted form as
// "### <label>\n\n<value>" sections; an empty optional field is "_No response_".

import { CATEGORIES, HELP_KINDS, LIMITS, MAX_TAGS, TAG, type Category, type Help, type HelpKind } from '../../shared/listing.ts'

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
  tags: 'Tags',
  helpKinds: 'Looking for help',
  helpNote: 'What help you need',
} as const

export interface Submission {
  name: string
  tagline: string
  description: string
  category: Category
  url: string
  repo: string
  tags?: string[]
  help?: Help
}

/** "Puzzle, pixel art; music" → ['puzzle', 'pixel-art', 'music'], or what's wrong with it. */
export function parseTags(input: string): { tags: string[] } | { error: string } {
  const tags = [
    ...new Set(
      input
        .split(/[,;\n]+/)
        .map((t) => t.trim().toLowerCase().replace(/^#/, '').replace(/[\s_]+/g, '-'))
        .filter(Boolean),
    ),
  ]
  if (tags.length > MAX_TAGS) return { error: `"${LABELS.tags}" has ${tags.length} tags; the most is ${MAX_TAGS}.` }
  const bad = tags.find((t) => !TAG.test(t))
  if (bad) return { error: `"${LABELS.tags}": "${bad.slice(0, 40)}" should be letters, digits and dashes, up to 24 characters.` }
  return { tags }
}

/** The ticked boxes of a checkboxes field ("- [X] Code" lines). */
export function ticked(value: string): string[] {
  return [...value.matchAll(/^\s*-\s*\[[xX]\]\s*(.+?)\s*$/gm)].map((m) => m[1])
}

/** The help a form asks for: none when no box is ticked; a note is needed when one is. */
function readHelp(f: Record<string, string>, errors: string[]): Help | undefined {
  const boxes = ticked(f[LABELS.helpKinds] ?? '').map((b) => b.toLowerCase())
  const kinds = HELP_KINDS.filter((k) => boxes.includes(k)) as HelpKind[]
  const note = (f[LABELS.helpNote] ?? '').trim()
  if (!kinds.length) return undefined
  if (!note) errors.push(`You ticked "${LABELS.helpKinds}"; say what help you need in "${LABELS.helpNote}".`)
  else if (note.length > LIMITS.helpNote) errors.push(`"${LABELS.helpNote}" is ${note.length} characters; the most is ${LIMITS.helpNote}.`)
  return { kinds, note }
}

function readTags(f: Record<string, string>, errors: string[]): string[] | undefined {
  const t = parseTags(f[LABELS.tags] ?? '')
  if ('error' in t) {
    errors.push(t.error)
    return undefined
  }
  return t.tags.length ? t.tags : undefined
}

/** A "change my listing's details" request: which listing, and its tags and help from now on. */
export interface Details {
  id: string
  tags?: string[]
  help?: Help
}

export function readDetails(body: string): { ok: true; value: Details } | { ok: false; errors: string[] } {
  const f = parseIssueForm(body)
  const errors: string[] = []
  const id = (f[LABELS.listing] ?? '').trim().toLowerCase()
  if (!id) errors.push(`"${LABELS.listing}" is empty.`)
  const tags = readTags(f, errors)
  const help = readHelp(f, errors)
  return errors.length ? { ok: false, errors } : { ok: true, value: { id, tags, help } }
}

/** Is this the details form (it has a listing id and a help field), rather than verify or a new listing? */
export const isDetailsForm = (body: string) => {
  const f = parseIssueForm(body)
  return LABELS.listing in f && LABELS.helpKinds in f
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
  const tags = readTags(f, errors)
  const help = readHelp(f, errors)
  if (errors.length) return { ok: false, errors }
  return {
    ok: true,
    value: {
      name: get('name'), tagline: get('tagline'), description: get('description'), category, url: get('url'), repo: repo!,
      ...(tags ? { tags } : {}),
      ...(help ? { help } : {}),
    },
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
