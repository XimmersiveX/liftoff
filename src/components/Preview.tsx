// A listing's picture. The image comes from the maker's repo, pinned to the reviewed commit. A
// listing without one (or whose image won't load) gets its initial set large on coloured paper, so
// a shelf never shows an empty frame.

import { useState } from 'react'
import type { Listing } from '../../shared/listing.ts'
import { hashOf } from '../lib/format.ts'

const TONES = 4

interface Props {
  listing: Listing
  /** card: cropped to the card's frame. page: shown whole on a paper mat. thumb: a small square. */
  variant: 'card' | 'page' | 'thumb'
  /** The first picture on a page loads eagerly; the rest wait until they're near the screen. */
  eager?: boolean
}

/** Does this listing have a picture to show? (False until proven otherwise for a broken one.) */
export function usePreview(listing: Listing): { src: string | null; failed: () => void } {
  const [broken, setBroken] = useState<string | null>(null)
  const src = listing.preview && broken !== listing.preview ? listing.preview : null
  return { src, failed: () => setBroken(listing.preview ?? null) }
}

export function Preview(props: Props) {
  return <PreviewView {...props} image={usePreview(props.listing)} />
}

/** The picture, when the page around it also needs to know whether it loaded (it owns `image`). */
export function PreviewView({ listing, variant, eager = false, image }: Props & { image: ReturnType<typeof usePreview> }) {
  const { src, failed } = image
  if (!src) {
    return (
      <div className={`preview preview--${variant} preview--type tone-${hashOf(listing.id) % TONES}`} aria-hidden="true">
        <span>{[...listing.name.trim()][0]?.toUpperCase()}</span>
      </div>
    )
  }
  return (
    <div className={`preview preview--${variant}`}>
      <img
        src={src}
        alt={variant === 'page' ? `A picture of ${listing.name}, from its repo` : ''}
        width={1200}
        height={630}
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : 'auto'}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={failed}
      />
    </div>
  )
}
