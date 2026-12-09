// The parts every page shares: the floating nav pill and the closing note at the foot.

import { SOURCE_URL } from '../config.ts'
import { HOME, type Route } from '../lib/router.ts'
import { IconUp } from './Icons.tsx'
import { Link } from './Link.tsx'
import { TornSheet } from './TornSheet.tsx'

export function Wordmark() {
  return (
    <span className="wordmark">
      <span className="wordmark__mark">
        <IconUp />
      </span>
      liftoff
    </span>
  )
}

export function Nav({ route }: { route: Route }) {
  const current = (name: Route['name']) => (route.name === name ? 'page' : undefined)
  return (
    <header className="nav">
      <nav className="nav__pill" aria-label="Main">
        <Link className="nav__home" to={HOME} aria-label="liftoff, the showcase" aria-current={current('home')}>
          <Wordmark />
        </Link>
        <Link className="nav__link" to={{ name: 'get-listed' }} aria-current={current('get-listed')}>
          Get listed
        </Link>
        <Link className="nav__link" to={{ name: 'about' }} aria-current={current('about')}>
          About
        </Link>
      </nav>
    </header>
  )
}

export function Footer() {
  return (
    <footer className="foot">
      <TornSheet seed="liftoff-foot" side="top" steps={150} radius={0} className="foot__sheet">
        <div className="container foot__in">
          <p className="foot__close">liftoff links to small apps on their makers’ own sites. It doesn’t host them, run their code or vouch for them.</p>
          <ul className="foot__links">
            <li>
              <Link to={HOME}>The showcase</Link>
            </li>
            <li>
              <Link to={{ name: 'get-listed' }}>Get listed</Link>
            </li>
            <li>
              <Link to={{ name: 'about' }}>About and rules</Link>
            </li>
            <li>
              <a href={SOURCE_URL} target="_blank" rel="noopener">
                liftoff’s source
              </a>
            </li>
          </ul>
          <p className="foot__fine">Set in Gabarito and Geist Mono, both under the SIL Open Font License.</p>
        </div>
      </TornSheet>
    </footer>
  )
}
