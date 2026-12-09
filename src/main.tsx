import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/gabarito/wght.css'
import '@fontsource-variable/geist-mono/wght.css'
import './styles/app.css'
import type { Listing } from '../shared/listing.ts'
import { App } from './App.tsx'
import { LISTINGS } from './lib/listings.ts'
import { keepDevQuery } from './lib/router.ts'
import { REAL_VOTES, type VoteApi } from './lib/useVotes.tsx'

let listings: Listing[] = LISTINGS
let votes: VoteApi = REAL_VOTES

// Dev only: ?fixtures fills the shelf with pretend listings (see src/dev/fixtures.ts). The build
// drops this branch, and the fixtures with it.
if (import.meta.env.DEV) {
  const mode = new URLSearchParams(window.location.search).get('fixtures')
  if (mode !== null) {
    keepDevQuery(window.location.search)
    const { fixtureSetup } = await import('./dev/fixtures.ts')
    const setup = fixtureSetup(mode, LISTINGS)
    listings = setup.listings
    votes = setup.votes ?? REAL_VOTES
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App listings={listings} votes={votes} />
  </StrictMode>,
)
