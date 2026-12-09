// One listing, at an address its maker can share: the way out to the app, the vote, the maker's
// own words, and the review slip.

import { useEffect, useState } from 'react'
import { listingStatus, type Listing } from '../../shared/listing.ts'
import { IconLink, IconOut } from '../components/Icons.tsx'
import { Link } from '../components/Link.tsx'
import { PreviewView, usePreview } from '../components/Preview.tsx'
import { ReviewSlip } from '../components/ReviewSlip.tsx'
import { VoteButton, VoteNote } from '../components/VoteButton.tsx'
import { bylineLead, formatDate, siteLabel } from '../lib/format.ts'
import { HOME } from '../lib/router.ts'
import { OUT, profileUrl } from '../config.ts'
import { listingTitle } from '../lib/sharePage.ts'

export function ListingPage({ listing }: { listing: Listing }) {
  const down = listingStatus(listing) === 'down'
  const image = usePreview(listing)
  const { src } = image

  return (
    <article className={src ? 'listing' : 'listing listing--bare'}>
      <div className="container">
        <p className="crumb">
          <Link className="link" to={HOME}>
            All apps
          </Link>
        </p>

        <div className="listing__grid">
          <div className="listing__main">
            <header className="listing__head">
              <h1>{listing.name}</h1>
              <p className="lead">{listing.tagline}</p>
              <p className="listing__by">
                {bylineLead(listing.category)}{' '}
                <a className="link" href={profileUrl(listing.maker)} {...OUT}>
                  {listing.maker}
                </a>
                , listed <time dateTime={listing.listedAt}>{formatDate(listing.listedAt)}</time>
              </p>
            </header>

            <div className="listing__act">
              <a className="btn btn--primary btn--big" href={listing.url} {...OUT}>
                Open the app
                <IconOut />
              </a>
              <div className="listing__votes">
                <VoteButton id={listing.id} name={listing.name} variant="page" />
                <ShareButton listing={listing} />
              </div>
              <VoteNote id={listing.id} />
              <p className="listing__where">
                {down ? 'This address didn’t answer at our last check: ' : 'Opens '}
                <b>{siteLabel(listing.url)}</b>
                {down ? '.' : ' in a new tab.'} It runs on the maker’s site, not on liftoff.
              </p>
            </div>

            <section className="listing__about" aria-labelledby="about-h">
              <h2 id="about-h">In the maker’s words</h2>
              <p>{listing.description}</p>
            </section>
          </div>

          <div className="listing__show">
            {src && (
              <figure className="listing__media">
                <PreviewView listing={listing} variant="page" eager image={image} />
              </figure>
            )}
            <div className="listing__slip">
              <ReviewSlip listing={listing} />
            </div>
          </div>
        </div>
      </div>
    </article>
  )
}

/** Copies this page's address (or opens the phone's share sheet), so a maker can pass it on. */
function ShareButton({ listing }: { listing: Listing }) {
  const [said, setSaid] = useState('')
  useEffect(() => {
    if (!said) return
    const t = setTimeout(() => setSaid(''), 4000)
    return () => clearTimeout(t)
  }, [said])

  const share = async () => {
    const url = window.location.origin + window.location.pathname
    try {
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: listingTitle(listing), text: listing.tagline, url })
        return
      }
      await navigator.clipboard.writeText(url)
      setSaid('Link copied')
    } catch (e) {
      // Closing the share sheet isn't a failure.
      if (e instanceof DOMException && e.name === 'AbortError') return
      setSaid('Couldn’t copy. The address bar has the link.')
    }
  }

  return (
    <>
      <button type="button" className="btn" onClick={share}>
        <IconLink />
        Share
      </button>
      <span className="listing__said" role="status">
        {said}
      </span>
    </>
  )
}
