// The part of a listing's page about its code and the people behind it. Every listing is open
// source, so every listing gets one: where the source is, its licence, and a way to say "I'm
// building something like this". When the maker asked for help it's a lilac sheet with their note
// and the places to start. liftoff has no accounts or messages: every link here goes to GitHub.

import type { ReactNode } from 'react'
import type { Listing } from '../../shared/listing.ts'
import { OUT, contributingUrl, detailsUrl, labelUrl, repoUrl, together } from '../config.ts'
import { helpKinds, issueCount, licenceName } from '../lib/format.ts'
import { wantsHelp } from '../lib/listings.ts'
import { IconOut, IconUsers } from './Icons.tsx'
import { TornSheet } from './TornSheet.tsx'

/** "3 open", "100+ open", "none open right now"; nothing when the re-check hasn't counted yet. */
const openIssues = (n: number | undefined) => (n === undefined ? null : n === 0 ? 'none open right now' : `${issueCount(n)} open`)

export function BuildWith({ listing }: { listing: Listing }) {
  const help = wantsHelp(listing) ? listing.help : undefined
  const takesIssues = listing.hasIssues !== false
  const canWrite = takesIssues || listing.hasDiscussions === true
  const where = listing.hasDiscussions ? 'discussion' : 'issue'

  const ways: { key: string; label: string; value: ReactNode }[] = []
  // A maker who asked for help gets both lists, counted or not; otherwise only lists with something in them.
  const issues = (key: string, label: string, name: string, n: number | undefined) => {
    if (!takesIssues || (!help && !n)) return
    ways.push({
      key,
      label: name,
      value: (
        <>
          <a href={labelUrl(listing.repo, label)} {...OUT}>
            See them on GitHub
          </a>
          {openIssues(n) && <span className="build__n num">{openIssues(n)}</span>}
        </>
      ),
    })
  }
  issues('first', 'good first issue', 'Good first issues', listing.firstIssues)
  issues('wanted', 'help wanted', 'Issues marked “help wanted”', listing.helpIssues)
  if (listing.contributing) {
    ways.push({
      key: 'guide',
      label: 'Contributing guide',
      value: (
        <a href={contributingUrl(listing.repo, listing.verifiedCommit, listing.contributing)} {...OUT}>
          <code>{listing.contributing}</code>
        </a>
      ),
    })
  }
  ways.push({
    key: 'source',
    label: 'Source',
    value: (
      <a href={repoUrl(listing.repo)} {...OUT}>
        <code>{listing.repo}</code>
      </a>
    ),
  })
  ways.push({
    key: 'licence',
    label: 'Licence',
    value: (
      <>
        {licenceName(listing.license)}
        {!listing.license && <span className="build__n">ask the maker before reusing the code</span>}
      </>
    ),
  })

  return (
    <section id="build" className={help ? 'build build--help' : 'build'} aria-labelledby="build-h">
      <TornSheet seed={`build-${listing.id}`} steps={110} className="build__sheet">
        <div className="build__in">
          <div className="build__ask">
            {help ? (
              <>
                <h2 id="build-h">Build it with them</h2>
                <p className="build__kinds">
                  <IconUsers size={24} />
                  <span>
                    {listing.maker} is looking for help with <b>{helpKinds(help.kinds)}</b>.
                  </span>
                </p>
                <figure className="build__note">
                  <figcaption>What they need, in their words</figcaption>
                  <blockquote>{help.note}</blockquote>
                </figure>
              </>
            ) : (
              <>
                <h2 id="build-h">The code is public</h2>
                <p className="build__lede">Read how {listing.name} is made, fork it, or tell {listing.maker} you’re making something like it.</p>
              </>
            )}
          </div>

          <dl className="build__ways">
            {ways.map((w) => (
              <div key={w.key}>
                <dt>{w.label}</dt>
                <dd>{w.value}</dd>
              </div>
            ))}
          </dl>

          <div className="build__foot">
            {canWrite ? (
              <>
                <a className="btn" href={together(listing)} {...OUT}>
                  I’m building something like this
                  <IconOut />
                </a>
                <p className="build__fine">
                  Opens a new {where} on the maker’s repo with a short hello you can change. You post it from your own GitHub account. liftoff has no accounts or messages, and sends nothing.
                </p>
              </>
            ) : (
              <p className="build__fine">This repo doesn’t take issues or discussions, so there’s no place to write to the maker there. The code is still public to read and fork.</p>
            )}
            <a className="build__yours" href={detailsUrl(listing.id)} {...OUT}>
              Made this? Change the help you ask for, or the tags
            </a>
          </div>
        </div>
      </TornSheet>
    </section>
  )
}
