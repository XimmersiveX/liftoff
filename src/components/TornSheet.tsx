// A sheet of paper with a torn edge: the page's one piece of material. The tear is a clip-path from
// seeded noise (lib/torn.ts); a paler twin sits a couple of pixels proud of it, like the fibre core
// that shows where real paper is pulled apart.

import { useMemo, type CSSProperties, type ReactNode } from 'react'
import { hashOf } from '../lib/format.ts'
import { tornPolygon, type TornSide } from '../lib/torn.ts'

interface Props {
  /** Any string: the same seed always tears the same way. */
  seed: string
  side?: TornSide
  /** How many points the torn edge has; wider sheets want more. */
  steps?: number
  /** Corner radius of the straight edge, in pixels (the theme's card radius by default). */
  radius?: number
  className?: string
  children: ReactNode
}

export function TornSheet({ seed, side = 'bottom', steps = 44, radius = 24, className = '', children }: Props) {
  const tear = useMemo(() => tornPolygon(hashOf(seed), { side, steps, radius }), [seed, side, steps, radius])
  return (
    <div className={`sheet sheet--${side} ${className}`} style={{ '--tear': tear } as CSSProperties}>
      <i className="sheet__fringe" aria-hidden="true" />
      <div className="sheet__body">{children}</div>
    </div>
  )
}
