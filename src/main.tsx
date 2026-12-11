import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/gabarito/wght.css'
import '@fontsource-variable/geist-mono/wght.css'
import './styles/app.css'
import type { Listing } from '../shared/listing.ts'
import { App } from './App.tsx'
import { LISTINGS } from './lib/listings.ts'
import { keepDevQuery } from './lib/router.ts'
import { STATS } from './lib/useStats.ts'
import type { StatsFile } from '../shared/stats.ts'

let listings: Listing[] = LISTINGS
let stats: StatsFile = STATS

// Dev only: ?fixtures fills the shelf with pretend listings (see src/dev/fixtures.ts). The build
// drops this branch, and the fixtures with it.
if (import.meta.env.DEV) {
  const mode = new URLSearchParams(window.location.search).get('fixtures')
  if (mode !== null) {
    keepDevQuery(window.location.search)
    const { fixtureSetup } = await import('./dev/fixtures.ts')
    const setup = fixtureSetup(mode, LISTINGS, STATS)
    listings = setup.listings
    stats = setup.stats
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App listings={listings} stats={stats} />
  </StrictMode>,
)
