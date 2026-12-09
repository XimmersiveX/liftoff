// Placeholder until the new design lands: lists what's published, nothing more.
import { createRoot } from 'react-dom/client'
import { LISTINGS } from './lib/listings.ts'

createRoot(document.getElementById('root')!).render(
  <ul>
    {LISTINGS.map((l) => (
      <li key={l.id}>
        <a href={l.url}>{l.name}</a>: {l.tagline}
      </li>
    ))}
  </ul>,
)
