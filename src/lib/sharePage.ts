// What a page is called and how it looks when its link is pasted somewhere. The browser tab title
// is set as you move around; the build also writes one small HTML file per listing with these tags
// in it (vite.config.ts), because chat apps and social sites read a link's tags without running any
// JavaScript. No JavaScript-only page can do that for itself.

import type { Listing } from '../../shared/listing.ts'
import type { Route } from './router.ts'

export const SITE_NAME = 'liftoff'
export const SITE_LINE = 'A showcase of small games, tools and toys people built. Every listing links out to its own site, pinned to the commit a person read.'

/** The browser tab's title for a page. */
export function pageTitle(route: Route, listing?: Pick<Listing, 'name'>): string {
  if (route.name === 'home') return `${SITE_NAME}: games, tools and toys people built`
  if (route.name === 'listing') return listing ? `${listing.name} on ${SITE_NAME}` : `No listing here, ${SITE_NAME}`
  if (route.name === 'get-listed') return `Get listed on ${SITE_NAME}`
  if (route.name === 'about') return `What ${SITE_NAME} is, and isn’t`
  return `Nothing here, ${SITE_NAME}`
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** Makes a maker's words safe to put inside an HTML attribute or element. */
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPES[c])

/** The tags that make a pasted link unfurl with the listing's own name, line and picture. */
export function shareTags(listing: Pick<Listing, 'name' | 'tagline' | 'preview'>): string {
  const title = escapeHtml(`${listing.name} on ${SITE_NAME}`)
  const line = escapeHtml(listing.tagline)
  const tags = [
    `<meta name="description" content="${line}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${line}" />`,
  ]
  if (listing.preview) {
    tags.push(`<meta property="og:image" content="${escapeHtml(listing.preview)}" />`, `<meta name="twitter:card" content="summary_large_image" />`)
  } else tags.push(`<meta name="twitter:card" content="summary" />`)
  return tags.join('\n    ')
}

/**
 * index.html rewritten for one listing: its title and share tags in place of the site's own.
 * The page between the markers is replaced; everything else (scripts, styles) is left alone.
 */
export function sharePage(indexHtml: string, listing: Pick<Listing, 'name' | 'tagline' | 'preview'>): string {
  const head = `<title>${escapeHtml(`${listing.name} on ${SITE_NAME}`)}</title>\n    ${shareTags(listing)}`
  const swapped = indexHtml.replace(/<!--share-->[\s\S]*?<!--\/share-->/, () => head)
  if (swapped === indexHtml) throw new Error('index.html has no <!--share--> … <!--/share--> block to replace')
  return swapped
}
