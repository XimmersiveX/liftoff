// The review slip: what was checked, by whom, at which commit, and what that does and doesn't mean.
// It's the thing liftoff is known by, so it's set as its own sheet of paper, torn off at the foot,
// in a colour that follows the listing's status.

import { listingStatus, type Listing } from '../../shared/listing.ts'
import { OUT as out, commitUrl, compareUrl, repoUrl, reportUrl, verifyUrl } from '../config.ts'
import { formatDate, hostName, licenceName, shortSha } from '../lib/format.ts'
import { IconAlert, IconChanged, IconCheck, IconFlag } from './Icons.tsx'
import { TornSheet } from './TornSheet.tsx'

export function ReviewSlip({ listing }: { listing: Listing }) {
  const status = listingStatus(listing)
  const sha = shortSha(listing.verifiedCommit)
  const newer = listing.latestCommit && listing.latestCommit !== listing.verifiedCommit ? listing.latestCommit : null
  const tone = status === 'verified' ? 'verified' : status === 'down' ? 'down' : 'changed'

  return (
    <TornSheet seed={`slip-${listing.id}`} className={`slip slip--${tone}`}>
      <section aria-labelledby="slip-h">
        <div className="slip__main">
          <h2 id="slip-h" className="slip__head">
            {status === 'verified' && <IconCheck size={24} />}
            {status === 'update-unverified' && <IconChanged size={24} />}
            {status === 'down' && <IconAlert size={24} />}
            {status === 'verified' && 'Verified at commit'}
            {status === 'update-unverified' && 'Changed since review'}
            {status === 'down' && 'Down at last check'}
          </h2>

          {status === 'update-unverified' && <p className="slip__lede">The maker has pushed newer code. The live app may differ from what was read.</p>}
          {status === 'down' && (
            <p className="slip__lede">
              The app’s address didn’t answer{listing.checkedAt ? ` on ${formatDate(listing.checkedAt)}` : ''}. It may be back by now.
            </p>
          )}

          <p className="slip__commit">
            {status !== 'verified' && <span>Reviewed at </span>}
            <a className="slip__sha" href={commitUrl(listing.repo, listing.verifiedCommit)} {...out} title={`Commit ${listing.verifiedCommit} on GitHub`}>
              {sha}
            </a>
            <span>
              on <time dateTime={listing.verifiedAt}>{formatDate(listing.verifiedAt)}</time>
            </span>
          </p>

          {newer && (
            <p className="slip__links">
              <a href={compareUrl(listing.repo, listing.verifiedCommit, newer)} {...out}>
                See what changed from <code>{sha}</code> to <code>{shortSha(newer)}</code>
              </a>
              <a href={verifyUrl(listing.id)} {...out}>
                Made this? Ask for a fresh review
              </a>
            </p>
          )}

          <figure className="slip__note">
            <figcaption>Reviewer’s note</figcaption>
            <blockquote>{listing.review}</blockquote>
          </figure>
        </div>

        <div className="slip__side">
          <dl className="slip__facts">
            <div>
              <dt>Source</dt>
              <dd>
                <a href={repoUrl(listing.repo)} {...out}>
                  <code>{listing.repo}</code>
                </a>
              </dd>
            </div>
            <div>
              <dt>Licence</dt>
              <dd>{licenceName(listing.license)}</dd>
            </div>
            <div>
              <dt>Hosted on</dt>
              <dd>{hostName(listing.url)}</dd>
            </div>
            <div>
              <dt>Re-checked</dt>
              <dd>Every night, for new commits and a dead link</dd>
            </div>
          </dl>
        </div>

        <div className="slip__foot">
          <p className="slip__fine">A person read the code at this one commit. That is a review of a snapshot: not a security audit, a certification, a warranty or an endorsement.</p>

          <a className="slip__report" href={reportUrl(listing.id)} {...out}>
            <IconFlag size={20} />
            Report something suspicious
          </a>
        </div>
      </section>
    </TornSheet>
  )
}
