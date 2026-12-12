import { describe, expect, it } from 'vitest'
import type { Listing } from '../../shared/listing.ts'
import { byActive, byNewest, byPopular, byTrending, filterListings, helpBoard, justLanded, pickRandom, similarTo, searchWords, similarity, tagCounts, wantsHelp } from './listings.ts'

const NOW = Date.parse('2026-12-09T12:00:00Z')
const DAY = 86_400_000
const SHA = 'a'.repeat(40)

/** A made-up listing, `age` days old. */
function make(id: string, over: Partial<Listing> & { age?: number } = {}): Listing {
  const { age = 1, ...rest } = over
  const at = new Date(NOW - age * DAY).toISOString()
  return {
    id,
    name: id,
    tagline: 'A line.',
    description: 'A paragraph.',
    category: 'game',
    url: `https://example-maker.github.io/${id}/`,
    repo: `example-maker/${id}`,
    maker: 'example-maker',
    verifiedCommit: SHA,
    verifiedAt: at,
    listedAt: at,
    review: 'Pretend review.',
    ...rest,
  }
}

const ids = (ls: Listing[]) => ls.map((l) => l.id)

describe('orders', () => {
  const old = make('old', { age: 60 })
  const mid = make('mid', { age: 10 })
  const fresh = make('fresh', { age: 0 })

  const stars = (n: Record<string, [number, number?]>) => Object.fromEntries(Object.entries(n).map(([id, [all, week = 0]]) => [id, { stars: all, starsWeek: week, forks: 0 }]))

  it('Popular: stars count most, but fade with age', () => {
    expect(ids(byPopular([old, mid, fresh], stars({ old: [10], mid: [10] }), NOW))).toEqual(['mid', 'fresh', 'old'])
    expect(ids(byPopular([old, mid, fresh], stars({ old: [500] }), NOW))).toEqual(['old', 'fresh', 'mid'])
  })

  it('New: newest first', () => {
    expect(ids(byNewest([old, fresh, mid]))).toEqual(['fresh', 'mid', 'old'])
    expect(ids(justLanded([old, fresh, mid], 14, NOW))).toEqual(['fresh', 'mid'])
  })

  it('Trending: the most stars gained this week', () => {
    expect(ids(byTrending([fresh, old, mid], stars({ old: [900, 10], mid: [20, 13], fresh: [3, 3] }), NOW))).toEqual(['mid', 'old', 'fresh'])
  })

  it('Trending: ties, and no numbers from GitHub, fall back to the Popular order', () => {
    const all = stars({ old: [500] })
    expect(ids(byTrending([old, mid, fresh], all, NOW))).toEqual(ids(byPopular([old, mid, fresh], all, NOW)))
    expect(ids(byTrending([old, mid, fresh], {}, NOW))).toEqual(ids(byPopular([old, mid, fresh], {}, NOW)))
    expect(ids(byTrending([old, mid, fresh], { ...all, ...stars({ mid: [2, 2] }) }, NOW))).toEqual(['mid', 'old', 'fresh'])
  })

  it('Active: the code changed most recently first; no numbers from GitHub go last, in the Popular order', () => {
    const at = (days: number) => new Date(NOW - days * DAY).toISOString()
    const s = { old: { stars: 0, forks: 0, pushedAt: at(1) }, mid: { stars: 0, forks: 0, pushedAt: at(30) } }
    expect(ids(byActive([fresh, mid, old], s, NOW))).toEqual(['old', 'mid', 'fresh'])
    expect(ids(byActive([old, mid, fresh], {}, NOW))).toEqual(ids(byPopular([old, mid, fresh], {}, NOW)))
  })

  it('never changes the list it was given', () => {
    const given = [old, mid, fresh]
    byActive(given, {}, NOW)
    byTrending(given, {}, NOW)
    byPopular(given, {}, NOW)
    byNewest(given)
    expect(ids(given)).toEqual(['old', 'mid', 'fresh'])
  })
})

describe('search', () => {
  const all = [
    make('gem-duel', { name: 'Gem Duel', tagline: 'A match-3 for two phones.', tags: ['puzzle', 'multiplayer'], maker: 'ann-makes' }),
    make('café', { name: 'Café Racer', tagline: 'Drive fast.', category: 'toy', help: { kinds: ['sound'], note: 'Engine noises wanted.' } }),
    make('ledger', { name: 'Ledger', tagline: 'Count things.', category: 'tool', description: 'Sums columns of numbers.' }),
  ]
  const find = (q: string) => ids(filterListings(all, { category: 'all', help: false, tags: [], q }))

  it('folds case, accents and punctuation', () => {
    expect(searchWords('  Café-Racer, MATCH 3!')).toEqual(['cafe', 'racer', 'match', '3'])
    expect(searchWords(' - ')).toEqual([])
  })

  it('finds a listing by its name, words, tags, kind, maker or the help it asks for', () => {
    expect(find('gem')).toEqual(['gem-duel'])
    expect(find('cafe')).toEqual(['café'])
    expect(find('match-3')).toEqual(['gem-duel'])
    expect(find('multiplayer')).toEqual(['gem-duel'])
    expect(find('tools')).toEqual(['ledger'])
    expect(find('ann-makes')).toEqual(['gem-duel'])
    expect(find('columns')).toEqual(['ledger'])
    expect(find('sound')).toEqual(['café'])
  })

  it('matches the start of a word, and needs every word', () => {
    expect(find('puzz')).toEqual(['gem-duel'])
    expect(find('uzzle')).toEqual([])
    expect(find('duel puzzle')).toEqual(['gem-duel'])
    expect(find('duel chess')).toEqual([])
  })

  it('leaves everything for an empty or blank search', () => {
    expect(find('')).toHaveLength(3)
    expect(find('  ,. ')).toHaveLength(3)
  })
})

describe('filterListings', () => {
  const help = { kinds: ['art' as const], note: 'Draw me a fish.' }
  const all = [
    make('a', { category: 'game', tags: ['puzzle', 'grid'], help }),
    make('b', { category: 'game', tags: ['puzzle'] }),
    make('c', { category: 'tool', tags: ['grid'], help }),
    make('d', { category: 'toy' }),
  ]
  const none = { category: 'all', help: false, tags: [], q: '' } as const

  it('leaves everything when nothing is set', () => {
    expect(filterListings(all, none)).toHaveLength(4)
  })

  it('filters by kind, by tag and by wanting help', () => {
    expect(ids(filterListings(all, { ...none, category: 'game' }))).toEqual(['a', 'b'])
    expect(ids(filterListings(all, { ...none, tags: ['grid'] }))).toEqual(['a', 'c'])
    expect(ids(filterListings(all, { ...none, help: true }))).toEqual(['a', 'c'])
  })

  it('combines them: every part must match', () => {
    expect(ids(filterListings(all, { ...none, category: 'game', help: true, tags: ['puzzle'] }))).toEqual(['a'])
    expect(ids(filterListings(all, { ...none, category: 'toy', help: true }))).toEqual([])
  })

  it('with several tags, leaves only the listings that have all of them', () => {
    expect(ids(filterListings(all, { ...none, tags: ['puzzle', 'grid'] }))).toEqual(['a'])
    expect(ids(filterListings(all, { ...none, tags: ['puzzle', 'calm'] }))).toEqual([])
  })

  it('does not count a help with no kinds as wanting help', () => {
    expect(wantsHelp(make('x'))).toBe(false)
    expect(wantsHelp(make('x', { help: { kinds: [], note: 'Nothing.' } }))).toBe(false)
    expect(wantsHelp(make('x', { help }))).toBe(true)
  })
})

describe('tagCounts', () => {
  it('counts each tag once per listing, most used first, then by name', () => {
    const all = [make('a', { tags: ['puzzle', 'grid', 'puzzle'] }), make('b', { tags: ['puzzle', 'calm'] }), make('c')]
    expect(tagCounts(all)).toEqual([
      { tag: 'puzzle', count: 2 },
      { tag: 'calm', count: 1 },
      { tag: 'grid', count: 1 },
    ])
  })
})

describe('similarTo', () => {
  const me = make('me', { category: 'game', tags: ['puzzle', 'grid', 'short'] })
  const twoTags = make('two-tags', { category: 'tool', tags: ['puzzle', 'grid'], age: 30 })
  const tagAndKind = make('tag-and-kind', { category: 'game', tags: ['puzzle'], age: 20 })
  const kindOld = make('kind-old', { category: 'game', age: 40 })
  const kindNew = make('kind-new', { category: 'game', tags: ['space'], age: 2 })
  const nothing = make('nothing', { category: 'toy', tags: ['calm'] })
  const down = make('down', { category: 'game', tags: ['puzzle', 'grid', 'short'], siteUp: false })

  it('scores a shared tag above a shared category', () => {
    expect(similarity(me, twoTags)).toBe(4)
    expect(similarity(me, tagAndKind)).toBe(3)
    expect(similarity(me, kindOld)).toBe(1)
    expect(similarity(me, nothing)).toBe(0)
  })

  it('puts the most shared tags first, then the same category, newest first among equals', () => {
    expect(ids(similarTo(me, [kindOld, nothing, kindNew, tagAndKind, me, twoTags, down], 4))).toEqual(['two-tags', 'tag-and-kind', 'kind-new', 'kind-old'])
  })

  it('leaves out itself, a listing that is down, and anything with nothing in common', () => {
    expect(similarTo(me, [me, down, nothing])).toEqual([])
  })

  it('stops at the number asked for', () => {
    expect(similarTo(me, [kindOld, kindNew, tagAndKind, twoTags])).toHaveLength(3)
  })
})

describe('helpBoard', () => {
  const help = { kinds: ['code' as const], note: 'Help.' }
  const asking = ['a', 'b', 'c', 'd', 'e'].map((id) => make(id, { help }))
  const all = [...asking, make('quiet'), make('down', { help, siteUp: false })]

  it('shows only makers who asked, whose site is up', () => {
    const board = helpBoard(all, 10, NOW)
    expect(ids(board).sort()).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('holds still through a day and reshuffles on another', () => {
    expect(ids(helpBoard(all, 3, NOW))).toEqual(ids(helpBoard(all, 3, NOW + 3_600_000)))
    const orders = new Set(Array.from({ length: 10 }, (_, i) => ids(helpBoard(all, 5, NOW + i * DAY)).join()))
    expect(orders.size).toBeGreaterThan(1)
  })

  it('gives every maker a turn at the front over time', () => {
    const first = new Set(Array.from({ length: 60 }, (_, i) => helpBoard(all, 1, NOW + i * DAY)[0].id))
    expect([...first].sort()).toEqual(['a', 'b', 'c', 'd', 'e'])
  })
})

describe('pickRandom', () => {
  const up = [make('a'), make('b'), make('c')]

  it('picks across the whole list and never past its end', () => {
    expect(pickRandom(up, () => 0)?.id).toBe('a')
    expect(pickRandom(up, () => 0.5)?.id).toBe('b')
    expect(pickRandom(up, () => 0.999)?.id).toBe('c')
    expect(pickRandom(up, () => 1)?.id).toBe('c')
  })

  it('skips a listing that is down, unless every one is', () => {
    const down = make('down', { siteUp: false })
    expect(pickRandom([down, ...up], () => 0)?.id).toBe('a')
    expect(pickRandom([down], () => 0)?.id).toBe('down')
  })

  it('has nothing to pick from an empty shelf', () => {
    expect(pickRandom([])).toBeUndefined()
  })
})
