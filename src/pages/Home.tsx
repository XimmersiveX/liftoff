// The showcase: every listing, by Popular, Trending, Active or New, found by a search, filtered by
// kind, by tags and by whether its maker wants help. The shelf is laid out for how full it is: nothing
// listed, one or two listings shown large, or a grid with the newest on a slip and the makers looking
// for help on a board.

import { useEffect, useMemo, useRef, useState } from 'react'
import { CATEGORIES, MAX_TAGS, type Listing } from '../../shared/listing.ts'
import { IconSearch, IconShuffle, IconUsers } from '../components/Icons.tsx'
import { Link } from '../components/Link.tsx'
import { ListingCard } from '../components/ListingCard.tsx'
import { Preview } from '../components/Preview.tsx'
import { TornSheet } from '../components/TornSheet.tsx'
import { appWord, byline, categoryPlural, emptyShelf, formatAgo, helpKinds } from '../lib/format.ts'
import { byActive, byNewest, byPopular, byTrending, filterListings, helpBoard, justLanded, pickRandom, searchWords, tagCounts, wantsHelp } from '../lib/listings.ts'
import { HOME, MAX_QUERY, navigate, routeHref, type Route, type Sort } from '../lib/router.ts'
import { useListings } from '../lib/useListings.ts'
import { useStats } from '../lib/useStats.ts'

type HomeRoute = Extract<Route, { name: 'home' }>

/** The search, the orders and the filters appear once there is more than one listing to pick from. */
const CONTROLS_FROM = 2
/** A grid needs a few cards to look like one; below this the listings are shown large instead. */
const GRID_FROM = 3
/** The "just landed" slip appears once the shelf is full enough that newest isn't the whole story. */
const SLIP_FROM = 4
/** The help board sits under this many cards (two full rows), so the shelf still starts the page. */
const BOARD_AFTER = 6
/** How many tags the row under the filters offers. */
const TAGS_SHOWN = 10

export function Home({ route }: { route: HomeRoute }) {
  const listings = useListings()
  const { repos } = useStats()
  const { category, help, tags, q } = route

  // Ordered once per order; a search or a filter only thins the ordered list (filter keeps the order).
  const ordered = useMemo(() => {
    if (route.sort === 'new') return byNewest(listings)
    if (route.sort === 'trending') return byTrending(listings, repos)
    if (route.sort === 'active') return byActive(listings, repos)
    return byPopular(listings, repos)
  }, [listings, route.sort, repos])
  const shown = useMemo(() => filterListings(ordered, { category, help, tags, q }), [ordered, category, help, tags, q])

  const landed = useMemo(() => (listings.length >= SLIP_FROM ? justLanded(listings).slice(0, 3) : []), [listings])
  const asking = useMemo(() => listings.filter(wantsHelp).length, [listings])
  const board = useMemo(() => helpBoard(listings), [listings])
  const grid = listings.length >= GRID_FROM
  const controls = listings.length >= CONTROLS_FROM
  const searched = tags.length > 0 || searchWords(q).length > 0
  const boardAt = grid && !route.help && !searched && board.length > 0 ? Math.min(BOARD_AFTER, shown.length) : -1
  const filtered = route.category !== 'all' || route.help || searched

  const surprise = () => {
    const pick = pickRandom(listings)
    if (pick) navigate(routeHref({ name: 'listing', id: pick.id }))
  }

  return (
    <>
      <section className={landed.length ? 'hero hero--split' : 'hero hero--wide'}>
        <div className="container hero__in">
          <div className="hero__text">
            <h1>Games, tools and toys people built.</h1>
            <div className="hero__side">
              <p className="lead">All open source, each pinned to the commit a person read. Open one, or help build it.</p>
              <p className="actions">
                <Link className="btn btn--primary" to={{ name: 'get-listed' }}>
                  List your app
                </Link>
                {grid && (
                  <button type="button" className="btn" onClick={surprise}>
                    <IconShuffle />
                    Surprise me
                  </button>
                )}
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
          {controls && <Search at={route} />}
          {controls && <Toolbar at={route} asking={asking} />}
          {controls && <TagRow at={route} listings={shown} />}
          {controls && searched && shown.length > 0 && (
            <p className="shelf__count" role="status">
              {appWord(shown.length)} of {listings.length}
            </p>
          )}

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
              <h3 className="blank__head">{emptyShelf(route)}</h3>
              <p>{listings.length === 1 ? 'There is 1 app' : `There are ${listings.length} apps`} on the shelf.</p>
              <Link className="btn" to={{ ...HOME, sort: route.sort }}>
                Show everything
              </Link>
            </div>
          )}

          {route.help && shown.length > 0 && (
            <p className="shelf__note">
              <IconUsers />
              <span>These makers are looking for people to build with. Each listing says what they need. You reach them on GitHub; liftoff has no accounts or messages.</span>
            </p>
          )}

          {shown.length > 0 && (
            <ul className={grid ? 'cards' : 'cards cards--wide'}>
              {shown.flatMap((l, i) => [
                i === boardAt ? <HelpBoard key="help-board" listings={board} asking={asking} at={route} /> : null,
                <ListingCard key={l.id} listing={l} wide={!grid} eager={i < 3} changed={route.sort === 'active' ? repos[l.id]?.pushedAt : undefined} />,
              ])}
              {boardAt === shown.length && <HelpBoard listings={board} asking={asking} at={route} />}
              <li className="spot">
                <h3 className="spot__head">This spot is open.</h3>
                <p>{filtered ? 'Built something like these, with its code public? It could sit here.' : 'Built something small that runs in a browser, with its code public? It could sit here.'}</p>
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

/** A lilac board in the middle of the shelf: a few makers who asked for help, a different few each day. */
function HelpBoard({ listings, asking, at }: { listings: Listing[]; asking: number; at: HomeRoute }) {
  return (
    <li className="board">
      <TornSheet seed="help-board" steps={130} className="board__sheet">
        <section className="board__in" aria-labelledby="board-h">
          <div className="board__head">
            <h3 id="board-h">Looking for a hand</h3>
            <p>Makers who’d like someone to build with. Their code is public, and so is the way in.</p>
            <Link className="board__all" to={{ ...HOME, sort: at.sort, help: true }}>
              {asking === 1 ? 'See the one asking' : `See all ${asking} asking`}
            </Link>
          </div>
          <ul className="board__list">
            {listings.map((l) => (
              <li key={l.id}>
                <Link className="board__item" to={{ name: 'listing', id: l.id }}>
                  <span className="board__name">{l.name}</span>
                  <span className="board__kinds">Wants {helpKinds(l.help?.kinds ?? [])}</span>
                  <span className="board__note">{l.help?.note}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </TornSheet>
    </li>
  )
}

const SORTS: { sort: Sort; label: string }[] = [
  { sort: 'popular', label: 'Popular' },
  { sort: 'trending', label: 'Trending' },
  { sort: 'active', label: 'Active' },
  { sort: 'new', label: 'New' },
]

function Toolbar({ at, asking }: { at: HomeRoute; asking: number }) {
  const { sort, category } = at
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
      <div className="toolbar__filters">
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
        {(asking > 0 || at.help) && (
          <Link className="pill pill--help" to={{ ...at, help: !at.help }} aria-current={at.help ? 'true' : undefined} aria-label={at.help ? 'Wants help: showing only these. Show all again' : `Show only the ${asking} that want help`}>
            <IconUsers />
            Wants help
            <span className="pill__n num">{asking}</span>
          </Link>
        )}
      </div>
    </div>
  )
}

/** How long typing pauses before the search reaches the address (and the shelf). */
const SEARCH_SETTLE_MS = 150

/**
 * The search box. What's typed shows at once; the address follows when typing pauses, replaced in
 * place so Back leaves the search whole (and Safari's limit on address changes is never reached).
 */
function Search({ at }: { at: HomeRoute }) {
  const [draft, setDraft] = useState(at.q)
  const latest = useRef(at)
  latest.current = at
  const timer = useRef<number | undefined>(undefined)
  // The address changed some other way ("Show everything", Back): show its search.
  const sent = useRef(at.q)
  useEffect(() => {
    if (at.q !== sent.current) {
      sent.current = at.q
      setDraft(at.q)
    }
  }, [at.q])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const send = (q: string) => {
    window.clearTimeout(timer.current)
    const href = routeHref({ ...latest.current, q })
    // The address drops a blank search, and the route reads it back as "".
    sent.current = q.trim() ? q : ''
    navigate(href, { replace: true })
  }

  return (
    <form
      className="search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        send(draft)
        // Enter on a phone: put the keyboard away so the results show.
        ;(document.activeElement as HTMLElement | null)?.blur()
      }}
    >
      <label className="visually-hidden" htmlFor="search">
        Search the apps
      </label>
      <IconSearch />
      <input
        id="search"
        className="search__input"
        type="search"
        value={draft}
        maxLength={MAX_QUERY}
        placeholder="Search by name, tag or maker"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        onChange={(e) => {
          const q = e.target.value
          setDraft(q)
          window.clearTimeout(timer.current)
          timer.current = window.setTimeout(() => send(q), SEARCH_SETTLE_MS)
        }}
      />
    </form>
  )
}

/**
 * The tags on the listings shown, each with how many it would leave: the chosen ones first and
 * pressed (pressing again lets go), then the most used, then the rest behind "All tags".
 */
function TagRow({ at, listings }: { at: HomeRoute; listings: Listing[] }) {
  const [everything, setEverything] = useState(false)
  const { chosen, rest } = useMemo(() => {
    const counts = tagCounts(listings)
    return {
      // A tag followed from a listing's page is shown even when nothing left carries it.
      chosen: at.tags.map((t) => counts.find((c) => c.tag === t) ?? { tag: t, count: 0 }),
      rest: at.tags.length < MAX_TAGS ? counts.filter((c) => !at.tags.includes(c.tag)) : [],
    }
  }, [listings, at.tags])
  if (!chosen.length && !rest.length) return null
  const offered = everything ? rest : rest.slice(0, TAGS_SHOWN)
  return (
    <div className={everything ? 'tagrow tagrow--all' : 'tagrow'}>
      <span className="tagrow__label" id="tagrow-l">
        Tags
      </span>
      <ul className="tags" aria-labelledby="tagrow-l">
        {[...chosen.map((c) => ({ ...c, on: true })), ...offered.map((c) => ({ ...c, on: false }))].map(({ tag, count, on }) => (
          <li key={tag}>
            <Link
              className="tag"
              to={{ ...at, tags: on ? at.tags.filter((t) => t !== tag) : [...at.tags, tag] }}
              aria-current={on ? 'true' : undefined}
              aria-label={on ? `${tag}, chosen: ${appWord(count)}. Let go` : undefined}
            >
              {tag}
              <span className="tag__n num">{count}</span>
            </Link>
          </li>
        ))}
        {rest.length > TAGS_SHOWN && (
          <li>
            <button type="button" className="tag tag--more" aria-expanded={everything} onClick={() => setEverything(!everything)}>
              {everything ? 'Fewer tags' : `All ${rest.length} tags`}
            </button>
          </li>
        )}
      </ul>
    </div>
  )
}
