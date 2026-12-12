// One listing on the shelf. The whole card leads to the listing's own page; the star link sits
// above that link so a tap on it goes to the repo on GitHub instead.

import { memo } from 'react'
import type { Listing } from '../../shared/listing.ts'
import { byline, formatAgo } from '../lib/format.ts'
import { wantsHelp } from '../lib/listings.ts'
import { HelpTag } from './Help.tsx'
import { Link } from './Link.tsx'
import { Preview } from './Preview.tsx'
import { StatusBadge } from './StatusBadge.tsx'
import { StarButton } from './StarButton.tsx'

interface Props {
  listing: Listing
  /** wide: picture beside the words, for a shelf with only one or two listings. */
  wide?: boolean
  eager?: boolean
  /** When the repo's code last changed, shown on the shelf in the Active order. */
  changed?: string
}

// Memoised: typing in the search re-renders the shelf, and most cards stay the same.
export const ListingCard = memo(function ListingCard({ listing, wide = false, eager = false, changed }: Props) {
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
          <StarButton listing={listing} variant="card" />
        </div>
        <div className="card__text">
          <p className="card__tagline">{listing.tagline}</p>
          {wantsHelp(listing) && <HelpTag help={listing.help} />}
        </div>
        <p className="card__foot">
          <span className="card__by">{byline(listing)}</span>
          {changed && <span className="card__changed">Code changed {formatAgo(changed)}</span>}
          <StatusBadge listing={listing} />
        </p>
      </div>
    </li>
  )
})
