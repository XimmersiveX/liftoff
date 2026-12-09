import { describe, expect, it } from 'vitest'
import { HOME, isLocalClick, parseRoute, routeHref } from './router.ts'

describe('parseRoute', () => {
  it('reads the showcase and its filters', () => {
    expect(parseRoute('/')).toEqual(HOME)
    expect(parseRoute('/', '?sort=new&cat=tool')).toEqual({ name: 'home', sort: 'new', category: 'tool' })
  })

  it('falls back to the defaults for filters it does not know', () => {
    expect(parseRoute('/', '?sort=oldest&cat=widgets')).toEqual(HOME)
  })

  it('reads a listing address, with or without a trailing slash', () => {
    expect(parseRoute('/app/hearthstead')).toEqual({ name: 'listing', id: 'hearthstead' })
    expect(parseRoute('/app/grid-garden/')).toEqual({ name: 'listing', id: 'grid-garden' })
  })

  it('reads the two written pages', () => {
    expect(parseRoute('/get-listed')).toEqual({ name: 'get-listed' })
    expect(parseRoute('/about/')).toEqual({ name: 'about' })
  })

  it('treats anything else as not found', () => {
    for (const path of ['/nope', '/app', '/app/', '/app/Not_A_Slug', '/app/a/b', '/about/more']) {
      expect(parseRoute(path), path).toEqual({ name: 'not-found' })
    }
  })
})

describe('routeHref', () => {
  it('writes the shortest address for each page', () => {
    expect(routeHref(HOME)).toBe('/')
    expect(routeHref({ name: 'home', sort: 'new', category: 'all' })).toBe('/?sort=new')
    expect(routeHref({ name: 'home', sort: 'popular', category: 'toy' })).toBe('/?cat=toy')
    expect(routeHref({ name: 'listing', id: 'hearthstead' })).toBe('/app/hearthstead')
    expect(routeHref({ name: 'get-listed' })).toBe('/get-listed')
    expect(routeHref({ name: 'about' })).toBe('/about')
  })

  it('round-trips through parseRoute', () => {
    const routes = [HOME, { name: 'home', sort: 'new', category: 'game' }, { name: 'listing', id: 'a-1' }, { name: 'get-listed' }, { name: 'about' }] as const
    for (const r of routes) {
      const [path, query = ''] = routeHref(r).split('?')
      expect(parseRoute(path, query && `?${query}`)).toEqual(r)
    }
  })

  it('carries the dev fixtures switch and nothing else', () => {
    expect(routeHref({ name: 'about' }, '?fixtures')).toBe('/about?fixtures')
    expect(routeHref({ name: 'listing', id: 'x' }, '?fixtures=paused&sort=new')).toBe('/app/x?fixtures=paused')
    expect(routeHref({ name: 'home', sort: 'new', category: 'all' }, '?cat=toy&fixtures=3')).toBe('/?sort=new&fixtures=3')
    expect(routeHref({ name: 'about' }, '?sort=new')).toBe('/about')
  })
})

describe('isLocalClick', () => {
  const plain = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false }

  it('handles a plain left click', () => {
    expect(isLocalClick(plain)).toBe(true)
    expect(isLocalClick(plain, '_self')).toBe(true)
  })

  it('leaves new-tab clicks and new-tab links to the browser', () => {
    expect(isLocalClick({ ...plain, metaKey: true })).toBe(false)
    expect(isLocalClick({ ...plain, ctrlKey: true })).toBe(false)
    expect(isLocalClick({ ...plain, button: 1 })).toBe(false)
    expect(isLocalClick(plain, '_blank')).toBe(false)
    expect(isLocalClick({ ...plain, defaultPrevented: true })).toBe(false)
  })
})
