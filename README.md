# liftoff

A showcase of small open-source apps people built (games, tools, toys) that run in the browser from
a public GitHub repo: **https://ximmersivex.github.io/liftoff/**

Try them on their makers' own sites, star the ones you like on GitHub (a star is the vote), and find
projects to build with: makers can say they're looking for help with code, art, sound, testing,
design or writing.

liftoff is plain files on GitHub Pages. It has no server, no accounts and no cookies, and it only
links out: it never hosts, embeds or runs anyone's code.

## Get your app listed

Your app needs a public GitHub repo and a live site on GitHub Pages (`something.github.io`) or
Cloudflare Pages (`something.pages.dev`). Then
[open a listing request](https://github.com/XimmersiveX/liftoff/issues/new?template=listing.yml).

A bot checks the repo within a minute or two and comments on the issue. A person then reviews it, and
the listing is published **pinned to the commit that was reviewed**. If you push later, the listing
says "update unverified" until you ask for the new commit to be verified. That review is not a
security audit, certification, warranty or endorsement.

## How it works

- `listings/*.json`: one file per published listing, written by the publish bot.
- `.github/workflows/`: the listing check, publishing, the nightly re-check of every listing, and the
  Pages build, which also reads each repo's stars and forks from GitHub every few hours.
- `src/`: the site (Vite + React). `scripts/`: the bot. `shared/`: what both use.

To work on it: `npm install`, `npm run dev`, then open http://localhost:5173/?fixtures for a full
shelf of made-up listings. `npm test` and `npm run build` must pass. See
[CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE).
