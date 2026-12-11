// A listing's numbers from GitHub: stars (and this week's), forks and the last push, with when they
// were read. Absent when the build had no numbers for it.

import type { Listing } from '../../shared/listing.ts'
import { OUT, repoUrl } from '../config.ts'
import { formatAgo, formatCount, forkWord, starWord } from '../lib/format.ts'
import { useStats } from '../lib/useStats.ts'

export function RepoNumbers({ listing }: { listing: Pick<Listing, 'id' | 'repo'> }) {
  const { at, repos } = useStats()
  const s = repos[listing.id]
  if (!s) return null
  const week = s.starsWeek ?? 0
  return (
    <div className="numbers">
      <p className="numbers__row">
        <span>
          <b className="num">{starWord(s.stars)}</b>
          {week > 0 && <span className="numbers__week num"> · {formatCount(week)} this week</span>}
        </span>
        <a className="link" href={`${repoUrl(listing.repo)}/forks`} {...OUT}>
          {forkWord(s.forks)}
        </a>
        {s.pushedAt && <span>Code changed {formatAgo(s.pushedAt)}</span>}
      </p>
      <p className="numbers__when">Numbers from GitHub, read {formatAgo(at)}. Starring the repo is how you vote.</p>
    </div>
  )
}
