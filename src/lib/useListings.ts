// The listings the page shows: the published ones, or (dev only) the fixtures main.tsx swapped in.

import { createContext, useContext } from 'react'
import type { Listing } from '../../shared/listing.ts'

export const ListingsContext = createContext<Listing[]>([])
export const useListings = () => useContext(ListingsContext)
