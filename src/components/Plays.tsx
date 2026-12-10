// How often a listing's "Open the app" was pressed, with a small chart of the last 30 days. Quiet on
// purpose, and absent altogether when the vote server can't be reached or nobody has opened it yet.

import type { PlayHistory } from '../../shared/votes.ts'
import { formatCount } from '../lib/format.ts'
import { usePlayHistory, useVotes } from '../lib/useVotes.tsx'

const BAR = 3
const GAP = 2
const HEIGHT = 32

export function Plays({ id }: { id: string }) {
  const { state } = useVotes()
  const history = usePlayHistory(id)
  const total = state.plays[id] ?? 0
  if (state.status !== 'ready' || total < 1) return null
  const week = state.playsWeek[id] ?? 0
  return (
    <div className="plays">
      <p className="plays__count">
        <span>
          Opened <b className="num">{formatCount(total)}</b> {total === 1 ? 'time' : 'times'}
        </span>
        {week > 0 && <span className="plays__week num">{formatCount(week)} this week</span>}
      </p>
      {history && <PlaysChart history={history} />}
    </div>
  )
}

/** One thin bar per day, oldest on the left. A day with no opens keeps a tick so the days stay countable. */
export function PlaysChart({ history }: { history: PlayHistory }) {
  const days = history.days
  const most = Math.max(0, ...days.map((d) => d.plays))
  if (!days.length || most < 1) return null
  const sum = days.reduce((n, d) => n + d.plays, 0)
  const width = days.length * (BAR + GAP) - GAP
  return (
    <figure className="plays__chart">
      <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-label={`Opened ${sum} ${sum === 1 ? 'time' : 'times'} in the last ${days.length} days; ${most} on the busiest day.`}>
        {days.map((d, i) => {
          const h = d.plays ? Math.max(2, Math.round((d.plays / most) * HEIGHT)) : 1
          return (
            <rect key={d.day} className={d.plays ? undefined : 'plays__none'} x={i * (BAR + GAP)} y={HEIGHT - h} width={BAR} height={h} rx={d.plays ? 1 : 0}>
              <title>{`${d.day}: ${d.plays}`}</title>
            </rect>
          )
        })}
      </svg>
      <figcaption>Opens a day, last {days.length} days</figcaption>
    </figure>
  )
}
