import { useCallback, useEffect, useRef, useState } from 'react'
import { check } from './lib/checks'
import { parseRepoUrl, readRepo, RepoError, repoSlug, type RepoRef } from './lib/github'
import type { Report } from './lib/types'
import { Results } from './components/Results'
import { CopyButton } from './components/CopyButton'
import { SHOWCASE } from './showcase'

type State =
  | { kind: 'idle' }
  | { kind: 'loading'; ref: RepoRef }
  | { kind: 'error'; message: string }
  | { kind: 'done'; ref: RepoRef; report: Report }

const GITHUB_PROMPT =
  "I built this project with you and want to put it on GitHub so I can get it online. I've never used git. Walk me through it one step at a time: making a free GitHub account, installing what I need, making sure no passwords or API keys get uploaded, and pushing this project to a new public repository. Stop after each step so I can tell you how it went."

function statusText(state: State): string {
  switch (state.kind) {
    case 'loading':
      return `Checking ${repoSlug(state.ref)}`
    case 'error':
      return state.message
    case 'done': {
      const n = state.report.findings.length
      return `Checked ${repoSlug(state.ref)}: ${n} ${n === 1 ? 'finding' : 'findings'}`
    }
    default:
      return ''
  }
}

function initialRepo(): string {
  return new URLSearchParams(window.location.search).get('repo') ?? ''
}

export default function App() {
  const [input, setInput] = useState(initialRepo)
  const [state, setState] = useState<State>({ kind: 'idle' })
  const [inputError, setInputError] = useState('')
  const resultsRef = useRef<HTMLDivElement>(null)
  // A new check cancels the one before it, so an older result can never replace a newer one.
  const inFlight = useRef<AbortController | null>(null)

  const run = useCallback(async (value: string) => {
    const ref = parseRepoUrl(value)
    if (!ref) {
      setInputError('That doesn\'t look like a GitHub link. It should look like github.com/your-name/your-app.')
      return
    }
    setInputError('')
    const url = new URL(window.location.href)
    url.searchParams.set('repo', repoSlug(ref))
    window.history.replaceState(null, '', url)
    inFlight.current?.abort()
    const controller = new AbortController()
    inFlight.current = controller
    setState({ kind: 'loading', ref })
    try {
      const snap = await readRepo(ref, controller.signal)
      if (!controller.signal.aborted) setState({ kind: 'done', ref, report: check(snap) })
    } catch (e) {
      if (controller.signal.aborted) return
      setState({ kind: 'error', message: e instanceof RepoError ? e.message : 'Something went wrong while reading the repo. Try again.' })
    }
  }, [])

  // A ?repo= link checks on arrival, once (StrictMode runs effects twice in development).
  const startedFromLink = useRef(false)
  useEffect(() => {
    const repo = initialRepo()
    if (repo && !startedFromLink.current) {
      startedFromLink.current = true
      void run(repo)
    }
  }, [run])

  useEffect(() => {
    if (state.kind !== 'idle') resultsRef.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
  }, [state.kind])

  return (
    <>
      <a className="skip" href="#main">Skip to the checker</a>
      <header className="nav">
        <div className="container nav-inner">
          <a className="wordmark" href="/">liftoff</a>
          <nav aria-label="Main">
            <a href="#how">How it works</a>
            <a href="#showcase">Showcase</a>
          </nav>
        </div>
      </header>

      <main id="main">
        <section className="hero">
          <div className="container hero-grid">
            <div className="hero-copy">
              <h1>Your app, online.</h1>
              <p className="lede">Paste your GitHub link and get a step-by-step launch plan.</p>
            </div>
            <form
              className="checker diecut"
              onSubmit={(e) => {
                e.preventDefault()
                void run(input)
              }}
            >
              <label htmlFor="repo">Your GitHub repo</label>
              <input
                id="repo"
                name="repo"
                type="text"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                placeholder="github.com/your-name/your-app"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                aria-invalid={inputError ? true : undefined}
                aria-describedby={inputError ? 'repo-error' : 'repo-hint'}
              />
              {inputError ? (
                <p id="repo-error" className="field-error">{inputError}</p>
              ) : (
                <p id="repo-hint" className="hint">Public repos only for now. We read it in your browser and keep nothing.</p>
              )}
              <div className="actions">
                <button className="btn btn--primary" type="submit" disabled={state.kind === 'loading'}>
                  {state.kind === 'loading' ? 'Checking…' : 'Check my app'}
                </button>
                <a className="btn" href="#github">No GitHub yet?</a>
              </div>
            </form>
          </div>
        </section>

        <p className="visually-hidden" role="status">
          {statusText(state)}
        </p>
        <div ref={resultsRef}>
          {state.kind === 'loading' && (
            <section className="results">
              <div className="container">
                <p className="label">Reading {repoSlug(state.ref)}</p>
                <div className="skeleton" aria-hidden="true">
                  <span /><span /><span />
                </div>
              </div>
            </section>
          )}
          {state.kind === 'error' && (
            <section className="results">
              <div className="container">
                <div className="notice notice--error">
                  <h2>Couldn’t check that one</h2>
                  <p>{state.message}</p>
                  <button type="button" className="btn" onClick={() => void run(input)}>Try again</button>
                </div>
              </div>
            </section>
          )}
          {state.kind === 'done' && (
            <Results report={state.report} repoName={repoSlug(state.ref)} onRecheck={() => void run(repoSlug(state.ref))} />
          )}
        </div>

        <section id="github" className="band band--ink">
          <div className="container github-grid">
            <div>
              <h2>No GitHub yet?</h2>
              <p>
                GitHub is where your code lives online, and every host reads from it. The AI you built with can set it up
                with you. Paste this in:
              </p>
            </div>
            <div className="prompt prompt--big diecut">
              <pre>{GITHUB_PROMPT}</pre>
              <CopyButton text={GITHUB_PROMPT} label="Copy prompt" />
            </div>
          </div>
        </section>

        <section id="how" className="how">
          <div className="container">
            <h2>Three steps</h2>
            <ol className="how-steps">
              <li className="diecut">
                <span className="num" aria-hidden="true">1</span>
                <h3>Push it to GitHub</h3>
                <p>Your project, in a public repo.</p>
              </li>
              <li className="diecut">
                <span className="num" aria-hidden="true">2</span>
                <h3>Paste the link</h3>
                <p>We look for what breaks online: leaked keys, local paths, missing settings.</p>
              </li>
              <li className="diecut">
                <span className="num" aria-hidden="true">3</span>
                <h3>Follow the plan</h3>
                <p>Exact steps for a free host, and prompts for your AI to fix the rest.</p>
              </li>
            </ol>
          </div>
        </section>

        <section id="showcase" className="showcase band">
          <div className="container">
            <h2>Launched</h2>
            {SHOWCASE.length ? (
              <ul className="showcase-grid">
                {SHOWCASE.map((a) => (
                  <li key={a.url} className="diecut">
                    <h3><a href={a.url} target="_blank" rel="noreferrer">{a.name}</a></h3>
                    <p>{a.blurb}</p>
                    <p className="label">by {a.builder}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty">
                Apps people put online with liftoff will show up here. Yours could be the first: submissions open soon.
              </p>
            )}
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container footer-inner">
          <span className="wordmark">liftoff</span>
          <p>
            liftoff reads public GitHub repos from your browser and stores nothing. It doesn't host apps or sell
            domains; it points you to the people who do.
          </p>
        </div>
      </footer>
    </>
  )
}
