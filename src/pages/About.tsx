// What liftoff is and isn't, why everything on it is open source, what the three statuses mean, how
// to report a listing and how to get one taken down.

import { IconAlert, IconChanged, IconCheck } from '../components/Icons.tsx'
import { Link } from '../components/Link.tsx'
import { OUT as out, REMOVE_URL, SOURCE_URL } from '../config.ts'

const DOES = [
  'Links to small apps on their makers’ own sites',
  'Lists only apps whose code is public',
  'Has a person read each one at one commit',
  'Checks nightly for new commits and dead links',
  'Shows which makers want help, and with what',
  'Uses GitHub stars as its votes, and keeps no counts of its own',
]
const DOES_NOT = [
  'Host, embed or run anyone’s code',
  'Audit, certify or guarantee anything',
  'Endorse an app or its maker',
  'Have accounts, profiles or messages, or set cookies',
  'Match people up, or promise a maker will reply',
  'Charge for a listing',
]


export function About() {
  return (
    <>
      <section className="hero hero--page hero--wide">
        <div className="container hero__in">
          <div className="hero__text">
            <h1>What liftoff is, and what it isn’t.</h1>
            <div className="hero__side">
              <p className="lead">Small open-source apps on a shelf, each a link to its maker’s site and its code. A place to find something to open, and someone to build with.</p>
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

      <section className="band-plain" aria-labelledby="open-h">
        <div className="container rows-split">
          <div className="rows-split__head">
            <h2 id="open-h">Open source is the point</h2>
            <p>Every listing’s code is public. You can open the app, and you can also see how it’s made and who made it.</p>
          </div>
          <dl className="rows">
            <div>
              <dt>Read the code</dt>
              <dd>Each listing links to its repo and names its licence, as GitHub reads it. The licence says what you may do with the code; a repo without one is public to read, and no more than that.</dd>
            </div>
            <div>
              <dt>Help build one</dt>
              <dd>A maker can say they’re looking for help: code, art, sound, testing, design or writing, with a note in their own words. Those listings are marked “wants help”, and link to the repo’s starter issues when it has some.</dd>
            </div>
            <div>
              <dt>Build alongside</dt>
              <dd>Making something like an app you found here? Its page has an “I’m building something like this” link. It opens a new discussion or issue on the maker’s repo, with a hello you can rewrite before you post it.</dd>
            </div>
            <div>
              <dt>It all happens on GitHub</dt>
              <dd>liftoff has no accounts and carries no messages. You write from your own GitHub account, in public, and the maker answers there if they want to.</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="band-plain" aria-labelledby="count-h">
        <div className="container rows-split">
          <h2 id="count-h">What the numbers are</h2>
          <dl className="rows">
            <div>
              <dt>Stars</dt>
              <dd>The votes. Each app’s star count is its repo’s stars on GitHub, so voting is starring the repo there, with your GitHub account. It also helps the maker on GitHub.</dd>
            </div>
            <div>
              <dt>Popular</dt>
              <dd>Stars, with newer listings given a head start so the top isn’t frozen.</dd>
            </div>
            <div>
              <dt>Trending</dt>
              <dd>The most stars gained in the last seven days.</dd>
            </div>
            <div>
              <dt>Active</dt>
              <dd>The apps whose code changed most recently, as GitHub said when the numbers were last read.</dd>
            </div>
            <div>
              <dt>How fresh</dt>
              <dd>The site asks GitHub for the numbers every few hours. liftoff counts nothing itself: no visits, no clicks, no cookies.</dd>
            </div>
          </dl>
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
                <a className="link" href={REMOVE_URL} {...out}>
                  Ask for it to come down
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
