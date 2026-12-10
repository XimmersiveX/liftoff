// One listing on the shelf. The whole card leads to the listing's own page; the vote button sits
// above that link so a tap on it votes instead.

import type { Listing } from '../../shared/listing.ts'
import { byline, openWord } from '../lib/format.ts'
import { wantsHelp } from '../lib/listings.ts'
import { useVotes } from '../lib/useVotes.tsx'
import { HelpTag } from './Help.tsx'
import { Link } from './Link.tsx'
import { Preview } from './Preview.tsx'
import { StatusBadge } from './StatusBadge.tsx'
import { VoteButton, VoteNote } from './VoteButton.tsx'

interface Props {
  listing: Listing
  /** wide: picture beside the words, for a shelf with only one or two listings. */
  wide?: boolean
  eager?: boolean
}

export function ListingCard({ listing, wide = false, eager = false }: Props) {
  const { state } = useVotes()
  const opens = state.status === 'ready' ? (state.plays[listing.id] ?? 0) : 0
  return (
    <li className={wide ? 'card card--wide' : 'card'}>
      <Preview listing={listing} variant="card" eager={eager} />
      <div className="card__body">
        <div className="card__top">
          <h3 className="card__name">
            <Link className="card__link" to={{ name: 'listing', id: listing.id }}>
              {listing.name}
            </Link>
          </h3>
          <VoteButton id={listing.id} name={listing.name} variant="card" />
        </div>
        <div className="card__text">
          <p className="card__tagline">{listing.tagline}</p>
          {wantsHelp(listing) && listing.help && <HelpTag help={listing.help} />}
          <VoteNote id={listing.id} />
        </div>
        <p className="card__foot">
          <span className="card__by">{byline(listing)}</span>
          {opens > 0 && <span className="card__opens num">{openWord(opens)}</span>}
          <StatusBadge listing={listing} />
        </p>
      </div>
    </li>
  )
}
