// The GitHub numbers baked into this build (generated/stats.json, written by `node scripts/listing.ts
// stats` in the Pages workflow). A build without that file still works: it just shows no numbers.

import { createContext, useContext } from 'react'
import type { StatsFile } from '../../shared/stats.ts'

const files = import.meta.glob<StatsFile>('../../generated/stats.json', { eager: true, import: 'default' })

export const NO_STATS: StatsFile = { at: '', repos: {} }

export const STATS: StatsFile = Object.values(files)[0] ?? NO_STATS

export const StatsContext = createContext<StatsFile>(NO_STATS)
export const useStats = () => useContext(StatsContext)
