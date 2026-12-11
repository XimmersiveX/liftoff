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
 * "liftoff". Also an index.html for each other page and a 404.html, because GitHub Pages serves
 * files and has no fallback of its own: an address it has no file for gets 404.html, which is the
 * app, and the app says plainly that nothing is there.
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
      for (const page of ['get-listed', 'about']) this.emitFile({ type: 'asset', fileName: `${page}/index.html`, source: html })
      this.emitFile({ type: 'asset', fileName: '404.html', source: html })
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

// BASE_PATH is where the site lives: "/liftoff/" on GitHub Pages (the Pages workflow sets it), "/" here.
export default defineConfig({
  base: (process.env.BASE_PATH ?? '').replace(/\/*$/, '/'),
  plugins: [react(), sharePages()],
})
