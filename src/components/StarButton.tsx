// The vote is a GitHub star: this opens the repo on GitHub, where the Star button is. The count is
// the one the build read from GitHub; liftoff keeps no counts of its own and sets no cookies.

import type { Listing } from '../../shared/listing.ts'
import { OUT, repoUrl } from '../config.ts'
import { formatCount, starWord } from '../lib/format.ts'
import { useStats } from '../lib/useStats.ts'
import { IconStar } from './Icons.tsx'

interface Props {
  listing: Pick<Listing, 'id' | 'name' | 'repo'>
  /** card: the count beside a star. page: the words and the count, large. */
  variant: 'card' | 'page'
}

export function StarButton({ listing, variant }: Props) {
  const stats = useStats().repos[listing.id]
  const label = `Star ${listing.name} on GitHub${stats ? `. ${starWord(stats.stars)} so far` : ''}. Opens GitHub in a new tab.`
  return (
    <a className={`star star--${variant}`} href={repoUrl(listing.repo)} {...OUT} aria-label={label} title="Star it on GitHub: that’s the vote">
      <IconStar />
      {variant === 'page' && <span>Star on GitHub</span>}
      {stats && <span className="star__count num">{formatCount(stats.stars)}</span>}
    </a>
  )
}
