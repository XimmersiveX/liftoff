// The quiet line on a card that says where a listing stands: verified at a commit, changed since
// the review, or down at the last check. Words and an icon, never colour alone.

import { listingStatus, type Listing } from '../../shared/listing.ts'
import { shortSha } from '../lib/format.ts'
import { IconAlert, IconChanged, IconCheck } from './Icons.tsx'

export function StatusBadge({ listing }: { listing: Listing }) {
  const status = listingStatus(listing)
  if (status === 'down') {
    return (
      <span className="status status--down">
        <IconAlert size={16} />
        Down at last check
      </span>
    )
  }
  if (status === 'update-unverified') {
    return (
      <span className="status status--changed">
        <IconChanged size={16} />
        Changed since review
      </span>
    )
  }
  return (
    <span className="status status--verified">
      <IconCheck size={16} />
      Verified at <code>{shortSha(listing.verifiedCommit)}</code>
    </span>
  )
}
