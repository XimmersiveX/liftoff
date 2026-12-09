// The whole site: which page the address asks for, inside the shared nav and foot.

import { Component, useEffect, type ReactNode } from 'react'
import type { Listing } from '../shared/listing.ts'
import { Footer, Nav } from './components/Chrome.tsx'
import { Link } from './components/Link.tsx'
import { pageTitle } from './lib/sharePage.ts'
import { HOME, useRoute } from './lib/router.ts'
import { ListingsContext } from './lib/useListings.ts'
import { VotesProvider, type VoteApi } from './lib/useVotes.tsx'
import { About } from './pages/About.tsx'
import { GetListed } from './pages/GetListed.tsx'
import { Home } from './pages/Home.tsx'
import { ListingPage } from './pages/ListingPage.tsx'

export function App({ listings, votes }: { listings: Listing[]; votes: VoteApi }) {
  const { route } = useRoute()
  const listing = route.name === 'listing' ? listings.find((l) => l.id === route.id) : undefined

  useEffect(() => {
    document.title = pageTitle(route, listing)
  }, [route, listing])

  let page: ReactNode
  if (route.name === 'home') page = <Home route={route} />
  else if (route.name === 'listing' && listing) page = <ListingPage listing={listing} />
  else if (route.name === 'listing') page = <Missing head="No listing at this address." line="It may have been taken down, or the link may be mistyped." />
  else if (route.name === 'get-listed') page = <GetListed />
  else if (route.name === 'about') page = <About />
  else page = <Missing head="Nothing at this address." line="The page may have moved, or the link may be mistyped." />

  return (
    <ListingsContext value={listings}>
      <VotesProvider api={votes}>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <Nav route={route} />
        <main id="main" tabIndex={-1}>
          <Fence key={route.name === 'listing' ? route.id : route.name}>{page}</Fence>
        </main>
        <Footer />
      </VotesProvider>
    </ListingsContext>
  )
}

function Missing({ head, line }: { head: string; line: string }) {
  return (
    <section className="hero hero--page hero--lone">
      <div className="container hero__in">
        <div className="hero__text">
          <h1>{head}</h1>
          <p className="lead">{line}</p>
          <p className="actions">
            <Link className="btn btn--primary" to={HOME}>
              Go to the showcase
            </Link>
          </p>
        </div>
      </div>
    </section>
  )
}

/** If a page throws while drawing, say so plainly instead of leaving a blank screen. */
class Fence extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }

  static getDerivedStateFromError() {
    return { broken: true }
  }

  componentDidCatch(error: unknown) {
    console.error('liftoff: a page failed to draw', error)
  }

  render() {
    if (!this.state.broken) return this.props.children
    return (
      <section className="hero hero--page hero--lone">
        <div className="container hero__in">
          <div className="hero__text">
            <h1>This page broke.</h1>
            <p className="lead">Something went wrong while drawing it. Loading it again usually fixes that.</p>
            <p className="actions">
              <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
                Load it again
              </button>
            </p>
          </div>
        </div>
      </section>
    )
  }
}
