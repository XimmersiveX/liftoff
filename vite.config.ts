import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { validateListing, type Listing } from './shared/listing.ts'
import { sharePage } from './src/lib/sharePage.ts'

/**
 * Writes dist/app/<id>/index.html for every listing: the same page as index.html, with the
 * listing's own title, line and picture in its tags, so a pasted link unfurls as the app and not as
 * "liftoff". Serve it with `try_files {path} {path}/index.html /index.html`; with the plain
 * index.html fallback everything still works, the link just unfurls as the site.
 */
function sharePages(): Plugin {
  return {
    name: 'liftoff-share-pages',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const index = bundle['index.html']
      if (!index || index.type !== 'asset') return
      const html = String(index.source)
      const dir = join(dirname(fileURLToPath(import.meta.url)), 'listings')
      for (const file of readdirSync(dir)) {
        if (!file.endsWith('.json')) continue
        let listing: Listing
        try {
          listing = JSON.parse(readFileSync(join(dir, file), 'utf8'))
        } catch {
          continue // The site skips a broken file too; the build shouldn't stop for one.
        }
        if (validateListing(listing).length) continue
        this.emitFile({ type: 'asset', fileName: `app/${listing.id}/index.html`, source: sharePage(html, listing) })
      }
    },
  }
}

// /api goes to the vote server (server/), as Caddy does in production.
export default defineConfig({
  plugins: [react(), sharePages()],
  server: { proxy: { '/api': 'http://127.0.0.1:8787' } },
})
