// The small lilac label that says a maker is looking for people to build with, and the tags a
// listing carries. Lilac paper means "wants help" everywhere on the site, and nothing else.

import type { Help, Listing } from '../../shared/listing.ts'
import { helpKinds } from '../lib/format.ts'
import { HOME } from '../lib/router.ts'
import { IconUsers } from './Icons.tsx'
import { Link } from './Link.tsx'

/** "Wants help: art and sound". Plain words on a card; a link to the section on a listing's page. */
export function HelpTag({ help, href }: { help: Help; href?: string }) {
  const inside = (
    <>
      <IconUsers size={16} />
      <span>
        Wants help: <b>{helpKinds(help.kinds)}</b>
      </span>
    </>
  )
  return href ? (
    <a className="helptag helptag--link" href={href}>
      {inside}
    </a>
  ) : (
    <span className="helptag">{inside}</span>
  )
}

/** A listing's tags, each a link to the showcase filtered to that tag. */
export function Tags({ listing }: { listing: Pick<Listing, 'tags' | 'name'> }) {
  if (!listing.tags?.length) return null
  return (
    <ul className="tags" aria-label={`Tags for ${listing.name}`}>
      {listing.tags.map((t) => (
        <li key={t}>
          <Link className="tag" to={{ ...HOME, tags: [t] }}>
            {t}
          </Link>
        </li>
      ))}
    </ul>
  )
}
