import { useMemo, useState } from 'react'
import { HOSTS, makePlan, type HostId, type Step } from '../lib/plan'
import type { Finding, Report } from '../lib/types'
import { CopyButton } from './CopyButton'

const SEVERITY_LABEL = { blocker: 'Fix before launch', warning: 'Worth fixing', tip: 'Good to know' }

function FindingCard({ f }: { f: Finding }) {
  return (
    <li className={`finding diecut finding--${f.severity}`}>
      <span className="tag">{SEVERITY_LABEL[f.severity]}</span>
      <h4>{f.title}</h4>
      <p>{f.detail}</p>
      {f.files.length > 0 && (
        <ul className="files">
          {f.files.slice(0, 5).map((p) => (
            <li key={p}><code>{p}</code></li>
          ))}
          {f.files.length > 5 && <li>and {f.files.length - 5} more</li>}
        </ul>
      )}
    </li>
  )
}

function PlanStep({ s }: { s: Step }) {
  return (
    <li className="step">
      <p>{s.text}</p>
      {s.copy && (
        <div className="copyline">
          <code>{s.copy}</code>
          <CopyButton text={s.copy} />
        </div>
      )}
      {s.prompt && (
        <div className="prompt">
          <p className="prompt-label">Ask your AI</p>
          <pre>{s.prompt}</pre>
          <CopyButton text={s.prompt} label="Copy prompt" />
        </div>
      )}
      {s.link && (
        <a className="out" href={s.link.url} target="_blank" rel="noreferrer">
          {s.link.label}
        </a>
      )}
    </li>
  )
}

export function Results({ report, repoName, onRecheck }: { report: Report; repoName: string; onRecheck: () => void }) {
  const [host, setHost] = useState<HostId>('vercel')
  const { stack, findings } = report
  const plan = useMemo(() => makePlan(report, host), [report, host])
  const { blockers } = plan

  return (
    <section className="results" aria-labelledby="results-head">
      <div className="container">
        <header className="results-head">
          <div>
            <h2 id="results-head">
              {!stack.supported ? 'Not supported yet' : blockers ? `${blockers} to fix, then launch` : 'Ready for launch'}
            </h2>
            <p className="results-sub">We checked {repoName}.</p>
          </div>
          <div className="results-meta">
            <span className="tag tag--lime">{stack.label}{stack.root ? ` in ${stack.root}/` : ''}</span>
            <button type="button" className="btn" onClick={onRecheck}>Check again</button>
          </div>
        </header>

        {!stack.supported && (
          <div className="notice">
            <p>
              {stack.kind === 'unknown'
                ? "We couldn't tell what kind of project this is. liftoff looks for an index.html or a package.json; if your app is in a folder, check that the folder was pushed to GitHub."
                : `liftoff's launch plans cover plain websites and Vite + React apps so far. ${stack.label} support is on the way. The checks below still apply.`}
            </p>
          </div>
        )}

        {findings.length > 0 ? (
          <ul className="findings">
            {findings.map((f) => (
              <FindingCard key={f.id} f={f} />
            ))}
          </ul>
        ) : (
          <p className="clean">No problems found in the files we checked.</p>
        )}

        {stack.supported && (
          <div className="plan">
            <div className="plan-head">
              <h3>Your launch plan</h3>
              <div className="chips" role="radiogroup" aria-label="Host">
                {(Object.keys(HOSTS) as HostId[]).map((id) => (
                  <button key={id} type="button" role="radio" aria-checked={host === id} className="chip" onClick={() => setHost(id)}>
                    {HOSTS[id].name}
                  </button>
                ))}
              </div>
            </div>
            <p className="plan-note">Each of these is free for a site like yours. Pick one and follow it top to bottom.</p>
            <ol className="plan-sections">
              {plan.sections.map((sec) => (
                <li key={sec.id} className={`plan-section plan-section--${sec.id}`}>
                  <h4>{sec.title}</h4>
                  {sec.intro && <p className="intro">{sec.intro}</p>}
                  <ol className="steps">
                    {sec.steps.map((s, i) => (
                      <PlanStep key={i} s={s} />
                    ))}
                  </ol>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </section>
  )
}
