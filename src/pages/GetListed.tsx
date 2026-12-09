// How a maker gets listed: what qualifies, and the five steps from form to nightly re-check.

import { IconOut } from '../components/Icons.tsx'
import { Link } from '../components/Link.tsx'
import { SUBMIT_URL } from '../config.ts'

const RULES: { title: string; line: string }[] = [
  { title: 'A static site', line: 'Plain HTML, CSS and JavaScript. No server of your own.' },
  { title: 'Public code on GitHub', line: 'Anyone can read the repo, so a review is possible.' },
  { title: 'Live on github.io or pages.dev', line: 'Hosted free on GitHub Pages or Cloudflare Pages.' },
  { title: 'No keys in the code', line: 'No API keys, tokens or passwords a browser can see.' },
]

const STEPS: { title: string; line: string }[] = [
  { title: 'You fill in one form', line: 'Its name, one line about it, the live address, the repo.' },
  { title: 'Bots check the basics', line: 'Public repo, live site, no keys, what the JavaScript calls.' },
  { title: 'A person reads it', line: 'They read the code and write a short note.' },
  { title: 'Your listing goes up', line: 'Pinned to the exact commit that was read.' },
  { title: 'It’s re-checked nightly', line: 'New commits show as “changed” until you ask for a fresh look.' },
]

export function GetListed() {
  return (
    <>
      <section className="hero hero--page hero--wide">
        <div className="container hero__in">
          <div className="hero__text">
            <h1>Show people the thing you built.</h1>
            <div className="hero__side">
              <p className="lead">A listing is free. It takes one form and a GitHub account.</p>
              <p className="actions">
                <a className="btn btn--primary" href={SUBMIT_URL} target="_blank" rel="noopener">
                  Open the listing form
                  <IconOut />
                </a>
                <Link className="link" to={{ name: 'about' }}>
                  What a listing promises
                </Link>
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="band-plain" aria-labelledby="rules-h">
        <div className="container rows-split">
          <h2 id="rules-h">Four things it needs</h2>
          <dl className="rows">
            {RULES.map((r) => (
              <div key={r.title}>
                <dt>{r.title}</dt>
                <dd>{r.line}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="band-plain" aria-labelledby="steps-h">
        <div className="container">
          <h2 id="steps-h">Five steps, one of them yours</h2>
          <ol className="steps">
            {STEPS.map((s) => (
              <li key={s.title}>
                <h3>{s.title}</h3>
                <p>{s.line}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="band-plain" aria-labelledby="close-h">
        <div className="container statement">
          <h2 id="close-h" className="statement__line">
            A listing is a link, a reviewer’s note and a commit. Nothing more is promised.
          </h2>
          <a className="btn" href={SUBMIT_URL} target="_blank" rel="noopener">
            Open the listing form
            <IconOut />
          </a>
        </div>
      </section>
    </>
  )
}
