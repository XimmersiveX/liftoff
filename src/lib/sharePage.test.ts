import { describe, expect, it } from 'vitest'
import { escapeHtml, pageTitle, sharePage, shareTags } from './sharePage.ts'

const INDEX = `<head>
    <!--share-->
    <title>liftoff</title>
    <meta name="description" content="The site." />
    <!--/share-->
    <link rel="icon" href="/favicon.svg" />
  </head><body><div id="root"></div><script src="/assets/index.js"></script></body>`

describe('pageTitle', () => {
  it('names each page', () => {
    expect(pageTitle({ name: 'home', sort: 'popular', category: 'all' })).toContain('liftoff')
    expect(pageTitle({ name: 'listing', id: 'grid-garden' }, { name: 'Grid Garden' })).toBe('Grid Garden on liftoff')
    expect(pageTitle({ name: 'listing', id: 'gone' })).toBe('No listing here, liftoff')
    expect(pageTitle({ name: 'get-listed' })).toBe('Get listed on liftoff')
  })
})

describe('shareTags', () => {
  it('uses the listing’s own name, line and picture', () => {
    const tags = shareTags({ name: 'Grid Garden', tagline: 'A five-minute puzzle.', preview: 'https://raw.githubusercontent.com/example-maker/grid-garden/abc/og.png' })
    expect(tags).toContain('<meta property="og:title" content="Grid Garden on liftoff" />')
    expect(tags).toContain('<meta property="og:description" content="A five-minute puzzle." />')
    expect(tags).toContain('<meta property="og:image" content="https://raw.githubusercontent.com/example-maker/grid-garden/abc/og.png" />')
    expect(tags).toContain('summary_large_image')
  })

  it('leaves the picture out when there is none', () => {
    const tags = shareTags({ name: 'Dice Tower', tagline: 'Roll any dice.' })
    expect(tags).not.toContain('og:image')
    expect(tags).toContain('content="summary"')
  })

  it('escapes a maker’s words so they cannot break out of the tag', () => {
    expect(escapeHtml(`"><script>alert('x')</script>&`)).toBe('&quot;&gt;&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;&amp;')
    const tags = shareTags({ name: 'A "quoted" <name>', tagline: 'Tom & Jerry' })
    expect(tags).not.toMatch(/content="[^"]*"[^ />]/)
    expect(tags).toContain('Tom &amp; Jerry')
    expect(tags).not.toContain('<name>')
  })
})

describe('sharePage', () => {
  it('swaps the site’s tags for the listing’s and leaves the rest alone', () => {
    const html = sharePage(INDEX, { name: 'Grid Garden', tagline: 'A five-minute puzzle.' })
    expect(html).toContain('<title>Grid Garden on liftoff</title>')
    expect(html).not.toContain('<title>liftoff</title>')
    expect(html).not.toContain('The site.')
    expect(html).toContain('<link rel="icon" href="/favicon.svg" />')
    expect(html).toContain('<script src="/assets/index.js"></script>')
  })

  it('keeps a dollar sign in a name as a dollar sign', () => {
    expect(sharePage(INDEX, { name: 'Cash $& Carry', tagline: 'x' })).toContain('<title>Cash $&amp; Carry on liftoff</title>')
  })

  it('refuses a page with no block to replace', () => {
    expect(() => sharePage('<head></head>', { name: 'x', tagline: 'y' })).toThrow(/share/)
  })
})
