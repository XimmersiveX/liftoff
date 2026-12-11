import { describe, expect, it } from 'vitest'
import { HOME, isLocalClick, parseRoute, routeHref, stripBase } from './router.ts'

describe('parseRoute', () => {
  it('reads the showcase and its filters', () => {
    expect(parseRoute('/')).toEqual(HOME)
    expect(parseRoute('/', '?sort=new&cat=tool')).toEqual({ ...HOME, sort: 'new', category: 'tool' })
    expect(parseRoute('/', '?sort=trending')).toEqual({ ...HOME, sort: 'trending' })
    expect(parseRoute('/', '?help=1&cat=game&tag=pixel-art')).toEqual({ ...HOME, category: 'game', help: true, tag: 'pixel-art' })
  })

  it('falls back to the defaults for filters it does not know', () => {
    expect(parseRoute('/', '?sort=oldest&cat=widgets')).toEqual(HOME)
    expect(parseRoute('/', '?help=yes&tag=')).toEqual(HOME)
    expect(parseRoute('/', '?tag=not%20a%20tag')).toEqual(HOME)
    expect(parseRoute('/', '?tag=<b>')).toEqual(HOME)
  })

  it('reads a tag in any case, since tags are stored lowercase', () => {
    expect(parseRoute('/', '?tag=Puzzle')).toEqual({ ...HOME, tag: 'puzzle' })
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
    expect(routeHref({ ...HOME, sort: 'new' })).toBe('/?sort=new')
    expect(routeHref({ ...HOME, sort: 'trending', help: true })).toBe('/?sort=trending&help=1')
    expect(routeHref({ ...HOME, tag: 'puzzle', category: 'game' })).toBe('/?cat=game&tag=puzzle')
    expect(routeHref({ ...HOME, category: 'toy' })).toBe('/?cat=toy')
    expect(routeHref({ name: 'listing', id: 'hearthstead' })).toBe('/app/hearthstead')
    expect(routeHref({ name: 'get-listed' })).toBe('/get-listed')
    expect(routeHref({ name: 'about' })).toBe('/about')
  })

  it('round-trips through parseRoute', () => {
    const routes = [HOME, { ...HOME, sort: 'new', category: 'game' }, { ...HOME, sort: 'trending', help: true, tag: 'pixel-art' }, { name: 'listing', id: 'a-1' }, { name: 'get-listed' }, { name: 'about' }] as const
    for (const r of routes) {
      const [path, query = ''] = routeHref(r).split('?')
      expect(parseRoute(path, query && `?${query}`)).toEqual(r)
    }
  })

  it('carries the dev fixtures switch and nothing else', () => {
    expect(routeHref({ name: 'about' }, '?fixtures')).toBe('/about?fixtures')
    expect(routeHref({ name: 'listing', id: 'x' }, '?fixtures=paused&sort=new')).toBe('/app/x?fixtures=paused')
    expect(routeHref({ ...HOME, sort: 'new' }, '?cat=toy&fixtures=3')).toBe('/?sort=new&fixtures=3')
    expect(routeHref({ ...HOME, help: true }, '?fixtures&tag=x')).toBe('/?help=1&fixtures')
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

describe('the base path', () => {
  it('puts the base in front of every address', () => {
    expect(routeHref({ name: 'about' }, '', '/liftoff')).toBe('/liftoff/about')
    expect(routeHref(HOME, '', '/liftoff')).toBe('/liftoff/')
    expect(routeHref({ ...HOME, sort: 'new' }, '', '/liftoff')).toBe('/liftoff/?sort=new')
  })

  it('takes it off again', () => {
    expect(stripBase('/liftoff/app/demo', '/liftoff')).toBe('/app/demo')
    expect(stripBase('/liftoff', '/liftoff')).toBe('/')
    expect(stripBase('/liftoff/', '/liftoff')).toBe('/')
    expect(stripBase('/liftoffish', '/liftoff')).toBe('/liftoffish')
    expect(stripBase('/about', '')).toBe('/about')
  })
})
