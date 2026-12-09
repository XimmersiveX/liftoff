// What liftoff is and isn't, what the three statuses mean, how to report a listing and how to get
// one taken down.

import { IconAlert, IconChanged, IconCheck } from '../components/Icons.tsx'
import { Link } from '../components/Link.tsx'
import { ISSUE_URL, SOURCE_URL } from '../config.ts'

const DOES = ['Links to small apps on their makers’ own sites', 'Has a person read each one at one commit', 'Checks nightly for new commits and dead links', 'Counts upvotes with one cookie and no login']
const DOES_NOT = ['Host, embed or run anyone’s code', 'Audit, certify or guarantee anything', 'Endorse an app or its maker', 'Charge for a listing']

const out = { target: '_blank', rel: 'noopener' } as const

export function About() {
  return (
    <>
      <section className="hero hero--page hero--wide">
        <div className="container hero__in">
          <div className="hero__text">
            <h1>What liftoff is, and what it isn’t.</h1>
            <div className="hero__side">
              <p className="lead">Small apps on a shelf, each a link to its maker’s site.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="band-plain" aria-labelledby="does-h">
        <div className="container twin">
          <div>
            <h2 id="does-h">What it does</h2>
            <ul className="plain">
              {DOES.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
          <div>
            <h2>What it doesn’t</h2>
            <ul className="plain">
              {DOES_NOT.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="band-plain" aria-labelledby="status-h">
        <div className="container">
          <h2 id="status-h">Three things a listing can say</h2>
          <table className="statuses">
            <thead>
              <tr>
                <th scope="col">On the listing</th>
                <th scope="col">What it means</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">
                  <span className="status status--verified">
                    <IconCheck size={20} />
                    Verified at commit
                  </span>
                </th>
                <td>The repo’s newest commit is the one a person read.</td>
              </tr>
              <tr>
                <th scope="row">
                  <span className="status status--changed">
                    <IconChanged size={20} />
                    Changed since review
                  </span>
                </th>
                <td>The maker has pushed since. The live app may differ until it’s read again.</td>
              </tr>
              <tr>
                <th scope="row">
                  <span className="status status--down">
                    <IconAlert size={20} />
                    Down at last check
                  </span>
                </th>
                <td>The app’s address didn’t answer the nightly check.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="band-plain" aria-labelledby="limit-h">
        <div className="container statement">
          <h2 id="limit-h" className="statement__line">
            Verified means a person read one snapshot. It isn’t a security audit, a certification, a warranty or an endorsement.
          </h2>
        </div>
      </section>

      <section className="band-plain" aria-labelledby="ask-h">
        <div className="container rows-split">
          <h2 id="ask-h">If something’s wrong</h2>
          <dl className="rows">
            <div>
              <dt>Report a listing</dt>
              <dd>Every listing has a “Report something suspicious” link. Reports are public GitHub issues, read by a person.</dd>
            </div>
            <div>
              <dt>Take yours down</dt>
              <dd>
                Makers can pull their own listing at any time.{' '}
                <a className="link" href={ISSUE_URL} {...out}>
                  Open an issue
                </a>{' '}
                from the account that listed it.
              </dd>
            </div>
            <div>
              <dt>Check our work</dt>
              <dd>
                liftoff’s own code and every listing file are public.{' '}
                <a className="link" href={SOURCE_URL} {...out}>
                  Read the source
                </a>{' '}
                or{' '}
                <Link className="link" to={{ name: 'get-listed' }}>
                  see how listing works
                </Link>
                .
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </>
  )
}
