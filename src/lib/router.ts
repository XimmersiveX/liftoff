// A small router on the History API: four pages and a not-found. Production (Caddy) and the dev
// server both fall back to index.html, so every path below loads the app.
//
//   /                     the showcase   (?sort=trending|new, ?cat=game|tool|toy|other, ?help=1, ?tag=puzzle)
//   /app/<listing id>     one listing
//   /get-listed           how to get listed
//   /about                what liftoff is and isn't

import { useSyncExternalStore } from 'react'
import { CATEGORIES, ID, TAG, type Category } from '../../shared/listing.ts'

export const SORTS = ['popular', 'trending', 'new'] as const
export type Sort = (typeof SORTS)[number]
export type CategoryFilter = Category | 'all'

export type Route =
  | {
      name: 'home'
      sort: Sort
      category: CategoryFilter
      /** Only listings whose maker is looking for help. */
      help: boolean
      /** Only listings with this tag. */
      tag: string | null
    }
  | { name: 'listing'; id: string }
  | { name: 'get-listed' }
  | { name: 'about' }
  | { name: 'not-found' }

export const HOME: Extract<Route, { name: 'home' }> = { name: 'home', sort: 'popular', category: 'all', help: false, tag: null }

const LISTING_PATH = new RegExp(`^/app/(${ID.source.slice(1, -1)})$`)

/** Which page an address shows. A trailing slash is fine; anything unknown is not-found. */
export function parseRoute(pathname: string, search = ''): Route {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') || '/' : pathname || '/'
  if (path === '/') {
    const q = new URLSearchParams(search)
    const cat = q.get('cat')
    const sort = q.get('sort')
    const tag = q.get('tag')?.toLowerCase() ?? ''
    return {
      name: 'home',
      sort: SORTS.includes(sort as Sort) ? (sort as Sort) : 'popular',
      category: CATEGORIES.includes(cat as Category) ? (cat as Category) : 'all',
      help: q.get('help') === '1',
      tag: TAG.test(tag) ? tag : null,
    }
  }
  if (path === '/get-listed') return { name: 'get-listed' }
  if (path === '/about') return { name: 'about' }
  const m = LISTING_PATH.exec(path)
  if (m) return { name: 'listing', id: m[1] }
  return { name: 'not-found' }
}

// The dev server's `?fixtures` switch, kept from page to page. main.tsx sets it on the dev server
// only, so the built site never carries anything.
let devCarry = ''
export const keepDevQuery = (search: string) => {
  devCarry = search
}

/**
 * The address of a page. Of `carry` (a query string), only the dev-only `fixtures` switch is kept;
 * everything else is dropped.
 */
export function routeHref(route: Route, carry = devCarry): string {
  const q = new URLSearchParams()
  let path = '/'
  if (route.name === 'home') {
    if (route.sort !== 'popular') q.set('sort', route.sort)
    if (route.category !== 'all') q.set('cat', route.category)
    if (route.help) q.set('help', '1')
    if (route.tag) q.set('tag', route.tag)
  } else if (route.name === 'listing') path = `/app/${route.id}`
  else if (route.name === 'get-listed') path = '/get-listed'
  else if (route.name === 'about') path = '/about'
  const fixtures = new URLSearchParams(carry).get('fixtures')
  if (fixtures !== null) q.set('fixtures', fixtures)
  // "fixtures=" reads worse than "fixtures" and means the same.
  const query = q.toString().replace(/=(?=&|$)/g, '')
  return query ? `${path}?${query}` : path
}

/** Should a click on this link be handled here, or left to the browser (new tab, other site)? */
export function isLocalClick(e: { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; defaultPrevented: boolean }, target?: string | null): boolean {
  return !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && (!target || target === '_self')
}

// ---- the browser side -------------------------------------------------------------------------

const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

function subscribe(l: () => void): () => void {
  listeners.add(l)
  window.addEventListener('popstate', l)
  return () => {
    listeners.delete(l)
    window.removeEventListener('popstate', l)
  }
}

const snapshot = () => window.location.pathname + window.location.search

/** Go to an address on this site without reloading. A new page starts at its top. */
export function navigate(href: string): void {
  const before = window.location.pathname
  window.history.pushState(null, '', href)
  emit()
  if (window.location.pathname !== before) {
    window.scrollTo(0, 0)
    // Move keyboard and screen-reader focus to the new page's content.
    requestAnimationFrame(() => document.getElementById('main')?.focus({ preventScroll: true }))
  }
}

/** The current route. */
export function useRoute(): Route {
  const at = useSyncExternalStore(subscribe, snapshot)
  const cut = at.indexOf('?')
  return cut < 0 ? parseRoute(at) : parseRoute(at.slice(0, cut), at.slice(cut))
}
