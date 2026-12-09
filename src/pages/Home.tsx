// The showcase: every listing, by Popular or New, filtered by kind. The shelf is laid out for how
// full it is: nothing listed, one or two listings shown large, or a grid with the newest on a slip.

import { useMemo } from 'react'
import { CATEGORIES, type Listing } from '../../shared/listing.ts'
import { Link } from '../components/Link.tsx'
import { ListingCard } from '../components/ListingCard.tsx'
import { Preview } from '../components/Preview.tsx'
import { TornSheet } from '../components/TornSheet.tsx'
import { byline, categoryPlural, formatAgo } from '../lib/format.ts'
import { byNewest, byPopular, justLanded } from '../lib/listings.ts'
import type { CategoryFilter, Route, Sort } from '../lib/router.ts'
import { useListings } from '../lib/useListings.ts'
import { useVotes } from '../lib/useVotes.tsx'

type HomeRoute = Extract<Route, { name: 'home' }>

/** A grid needs a few cards to look like one; below this the listings are shown large instead. */
const GRID_FROM = 3
/** The "just landed" slip appears once the shelf is full enough that newest isn't the whole story. */
const SLIP_FROM = 4

export function Home({ route }: { route: HomeRoute }) {
  const listings = useListings()
  const { state } = useVotes()

  const shown = useMemo(() => {
    const kind = route.category === 'all' ? listings : listings.filter((l) => l.category === route.category)
    return route.sort === 'new' ? byNewest(kind) : byPopular(kind, state.counts)
  }, [listings, route.category, route.sort, state.counts])

  const landed = useMemo(() => (listings.length >= SLIP_FROM ? justLanded(listings).slice(0, 3) : []), [listings])
  const grid = listings.length >= GRID_FROM

  return (
    <>
      <section className={landed.length ? 'hero hero--split' : 'hero hero--wide'}>
        <div className="container hero__in">
          <div className="hero__text">
            <h1>Games, tools and toys people built.</h1>
            <div className="hero__side">
              <p className="lead">Every listing links out, pinned to the commit a person read.</p>
              <p className="actions">
                <Link className="btn btn--primary" to={{ name: 'get-listed' }}>
                  List your app
                </Link>
                <Link className="link" to={{ name: 'about' }}>
                  What “verified” means
                </Link>
              </p>
            </div>
          </div>
          {landed.length > 0 && <JustLanded listings={landed} />}
        </div>
      </section>

      <section className="shelf" aria-labelledby="shelf-h">
        <div className="container">
          <h2 id="shelf-h" className="visually-hidden">
            All apps
          </h2>
          {grid && <Toolbar sort={route.sort} category={route.category} />}

          {listings.length === 0 && (
            <div className="blank">
              <h3 className="blank__head">Nothing is listed yet.</h3>
              <p>The first app to pass review will sit here.</p>
              <Link className="btn" to={{ name: 'get-listed' }}>
                See how to get listed
              </Link>
            </div>
          )}

          {listings.length > 0 && shown.length === 0 && (
            <div className="blank">
              <h3 className="blank__head">{route.category === 'other' ? 'Nothing else' : `No ${categoryPlural(route.category as Exclude<CategoryFilter, 'all'>).toLowerCase()}`} listed yet.</h3>
              <p>{listings.length === 1 ? 'There is 1 other app' : `There are ${listings.length} other apps`} on the shelf.</p>
              <Link className="btn" to={{ ...route, category: 'all' }}>
                Show everything
              </Link>
            </div>
          )}

          {shown.length > 0 && (
            <ul className={grid ? 'cards' : 'cards cards--wide'}>
              {shown.map((l, i) => (
                <ListingCard key={l.id} listing={l} wide={!grid} eager={i < 3} />
              ))}
              <li className="spot">
                <h3 className="spot__head">This spot is open.</h3>
                <p>Built something small that runs in a browser? It could sit here.</p>
                <Link className="link" to={{ name: 'get-listed' }}>
                  See how to get listed
                </Link>
              </li>
            </ul>
          )}
        </div>
      </section>
    </>
  )
}

function JustLanded({ listings }: { listings: Listing[] }) {
  return (
    <TornSheet seed="just-landed" className="landed">
      <section aria-labelledby="landed-h">
        <h2 id="landed-h" className="landed__head">
          Just landed
        </h2>
        <ol className="landed__list">
          {listings.map((l) => (
            <li key={l.id}>
              <Link className="landed__item" to={{ name: 'listing', id: l.id }}>
                <Preview listing={l} variant="thumb" eager />
                <span className="landed__name">{l.name}</span>
                <span className="landed__meta">
                  {byline(l)}, listed <time dateTime={l.listedAt}>{formatAgo(l.listedAt)}</time>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </TornSheet>
  )
}

const SORTS: { sort: Sort; label: string }[] = [
  { sort: 'popular', label: 'Popular' },
  { sort: 'new', label: 'New' },
]

function Toolbar({ sort, category }: { sort: Sort; category: CategoryFilter }) {
  const at: HomeRoute = { name: 'home', sort, category }
  return (
    <div className="toolbar">
      <ul className="seg" aria-label="Order">
        {SORTS.map((s) => (
          <li key={s.sort}>
            <Link className="pill" to={{ ...at, sort: s.sort }} aria-current={sort === s.sort ? 'true' : undefined}>
              {s.label}
            </Link>
          </li>
        ))}
      </ul>
      <ul className="seg seg--kinds" aria-label="Kind">
        <li>
          <Link className="pill" to={{ ...at, category: 'all' }} aria-current={category === 'all' ? 'true' : undefined}>
            Everything
          </Link>
        </li>
        {CATEGORIES.map((c) => (
          <li key={c}>
            <Link className="pill" to={{ ...at, category: c }} aria-current={category === c ? 'true' : undefined}>
              {categoryPlural(c)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
