import { describe, expect, it } from 'vitest'
import { byline, categoryPlural, emptyShelf, helpKinds, issueCount, licenceName, forkWord, formatAgo, formatCount, formatDate, hashOf, hostName, shortSha, siteLabel, starWord } from './format.ts'

const NOW = Date.parse('2026-12-09T12:00:00Z')

describe('commits and dates', () => {
  it('shortens a commit to seven characters', () => {
    expect(shortSha('0937f6fa0b4d4e802b448d59f5370ab8e197a95f')).toBe('0937f6f')
  })

  it('writes a date the same way whatever the time zone', () => {
    expect(formatDate('2026-12-09T00:00:00Z')).toBe('9 December 2026')
    expect(formatDate('2026-12-09T23:59:59Z')).toBe('9 December 2026')
    expect(formatDate('not a date')).toBe('an unknown date')
  })

  it('says how long ago in the words a person would use', () => {
    expect(formatAgo('2026-12-09T08:00:00Z', NOW)).toBe('today')
    expect(formatAgo('2026-12-08T10:00:00Z', NOW)).toBe('yesterday')
    expect(formatAgo('2026-12-04T12:00:00Z', NOW)).toBe('5 days ago')
    expect(formatAgo('2026-11-18T12:00:00Z', NOW)).toBe('3 weeks ago')
    expect(formatAgo('2026-09-01T12:00:00Z', NOW)).toBe('on 1 September 2026')
  })
})

describe('counts', () => {
  it('keeps small counts whole and shortens large ones without rounding up', () => {
    expect(formatCount(0)).toBe('0')
    expect(formatCount(999)).toBe('999')
    expect(formatCount(1000)).toBe('1k')
    expect(formatCount(1284)).toBe('1.2k')
    expect(formatCount(1999)).toBe('1.9k')
    expect(formatCount(14_950)).toBe('14k')
    expect(formatCount(2_400_000)).toBe('2.4m')
    expect(formatCount(-3)).toBe('0')
  })

  it('says star or stars', () => {
    expect(starWord(1)).toBe('1 star')
    expect(starWord(0)).toBe('0 stars')
    expect(starWord(1284)).toBe('1.2k stars')
  })
})

describe('sites and makers', () => {
  it('reads a live address without its scheme or trailing slash', () => {
    expect(siteLabel('https://example-maker.github.io/grid-garden/')).toBe('example-maker.github.io/grid-garden')
    expect(siteLabel('https://dice-tower.pages.dev/')).toBe('dice-tower.pages.dev')
  })

  it('names the two hosts liftoff accepts', () => {
    expect(hostName('https://example-maker.github.io/grid-garden/')).toBe('GitHub Pages')
    expect(hostName('https://dice-tower.pages.dev/')).toBe('Cloudflare Pages')
    expect(hostName('https://example.com/')).toBe('another host')
  })

  it('writes the byline as a sentence', () => {
    expect(byline({ category: 'game', maker: 'example-maker' })).toBe('A game by example-maker')
    expect(byline({ category: 'other', maker: 'example-maker' })).toBe('Made by example-maker')
    expect(categoryPlural('toy')).toBe('Toys')
  })

  it('hashes a string to the same number every time', () => {
    expect(hashOf('hearthstead')).toBe(hashOf('hearthstead'))
    expect(hashOf('hearthstead')).not.toBe(hashOf('grid-garden'))
    expect(Number.isInteger(hashOf(''))).toBe(true)
  })
})

describe('help, stars, forks and licences', () => {
  it('lists the kinds of help as a person would say them', () => {
    expect(helpKinds(['code'])).toBe('code')
    expect(helpKinds(['art', 'sound'])).toBe('art and sound')
    expect(helpKinds(['code', 'art', 'testing'])).toBe('code, art and testing')
    expect(helpKinds([])).toBe('')
  })

  it('counts forks in words', () => {
    expect(forkWord(1)).toBe('1 fork')
    expect(forkWord(1284)).toBe('1.2k forks')
  })

  it('stops counting issues where the re-check does', () => {
    expect(issueCount(3)).toBe('3')
    expect(issueCount(99)).toBe('99')
    expect(issueCount(100)).toBe('100+')
    expect(issueCount(250)).toBe('100+')
  })

  it('names a licence, or says plainly that there is none', () => {
    expect(licenceName('MIT')).toBe('MIT')
    expect(licenceName(undefined)).toBe('None found in the repo')
    expect(licenceName('NOASSERTION')).not.toContain('NOASSERTION')
  })

  it('words the empty shelf for the filters that emptied it', () => {
    expect(emptyShelf({ category: 'game', help: false, tags: [], q: '' })).toBe('No games listed yet.')
    expect(emptyShelf({ category: 'other', help: false, tags: [], q: '' })).toBe('Nothing else listed yet.')
    expect(emptyShelf({ category: 'all', help: true, tags: [], q: '' })).toBe('No apps are asking for help right now.')
    expect(emptyShelf({ category: 'tool', help: false, tags: ['puzzle'], q: '' })).toBe('No tools tagged “puzzle” yet.')
    expect(emptyShelf({ category: 'toy', help: true, tags: ['calm'], q: '' })).toBe('No toys tagged “calm” are asking for help right now.')
    expect(emptyShelf({ category: 'all', help: false, tags: ['puzzle', 'multiplayer'], q: '' })).toBe('No apps tagged “puzzle” and “multiplayer” yet.')
    expect(emptyShelf({ category: 'game', help: false, tags: ['puzzle'], q: ' chess ' })).toBe('No games tagged “puzzle” match “chess”.')
    expect(emptyShelf({ category: 'all', help: true, tags: [], q: 'chess' })).toBe('No apps match “chess” and are asking for help.')
  })
})
