// How a maker gets listed: what qualifies, the five steps from form to nightly re-check, and how to
// say you're looking for people to build with.

import { IconOut } from '../components/Icons.tsx'
import { Link } from '../components/Link.tsx'
import { HELP_KINDS, LIMITS, MAX_TAGS } from '../../shared/listing.ts'
import { OUT, SUBMIT_URL } from '../config.ts'
import { helpKinds } from '../lib/format.ts'

const RULES: { title: string; line: string }[] = [
  { title: 'A static site', line: 'Plain HTML, CSS and JavaScript. No server of your own.' },
  { title: 'Public code on GitHub', line: 'Anyone can read the repo. That makes a review possible, and lets people learn from it or join in.' },
  { title: 'Live on github.io or pages.dev', line: 'Hosted free on GitHub Pages or Cloudflare Pages.' },
  { title: 'No keys in the code', line: 'No API keys, tokens or passwords a browser can see.' },
]

const WITH: { title: string; line: string }[] = [
  { title: 'Say what help you want', line: `The form asks if you’re looking for help. Tick the kinds (${helpKinds(HELP_KINDS)}) and write a short note, up to ${LIMITS.helpNote} characters. Leave it empty if you’re not.` },
  { title: 'Add a few tags', line: `Up to ${MAX_TAGS}, like “puzzle” or “pixel-art”. People use them to find projects like yours, and yours shows beside the ones like it.` },
  { title: 'Change them when you like', line: 'Your listing’s page has a “Made this?” link that opens a short form for the help and the tags. Found your people? Clear the help and the label comes off.' },
  { title: 'People reach you on GitHub', line: 'liftoff has no accounts and no messages. Someone who wants to help, or who’s building something similar, opens an issue or a discussion on your repo.' },
]

const STEPS: { title: string; line: string }[] = [
  { title: 'You fill in one form', line: 'Its name, one line about it, the live address, the repo. Tags and a call for help if you like.' },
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
                <a className="btn btn--primary" href={SUBMIT_URL} {...OUT}>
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

      <section className="band-plain" aria-labelledby="with-h">
        <div className="container rows-split">
          <div className="rows-split__head">
            <h2 id="with-h">Looking for people to build with?</h2>
            <p>Every app here is open source, so anyone can pitch in. Say so on your listing and it’s marked “wants help” on the shelf.</p>
          </div>
          <dl className="rows">
            {WITH.map((r) => (
              <div key={r.title}>
                <dt>{r.title}</dt>
                <dd>{r.line}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="band-plain" aria-labelledby="close-h">
        <div className="container statement">
          <h2 id="close-h" className="statement__line">
            A listing is a link, a reviewer’s note and a commit. Asking for help doesn’t promise anyone will answer.
          </h2>
          <a className="btn" href={SUBMIT_URL} {...OUT}>
            Open the listing form
            <IconOut />
          </a>
        </div>
      </section>
    </>
  )
}
