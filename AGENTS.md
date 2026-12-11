# liftoff

A showcase of small open-source apps people built (games, tools, toys) that run as static sites with
public source on GitHub, hosted on GitHub Pages (`*.github.io`) or Cloudflare Pages (`*.pages.dev`).
Visitors browse, open an app on its own site (liftoff only links out: it never hosts, embeds or runs
anyone's code), upvote the ones they like, and find projects to build with: a maker can say they're
looking for help (code, art, sound, testing, design, writing), and every listing links to where to
join in or say "I'm building something like this". liftoff has no accounts or messages; all of that
happens on GitHub (issues, Discussions, the repo's contributing guide).

Makers get listed through GitHub issues on this repo, the way the Omarchy plugin marketplace works:
a form, a bot check, a person's review, then the listing is published **pinned to the commit that was
reviewed**. A nightly re-check marks listings whose repo has moved on ("update unverified") or whose
site is down. Verification covers one snapshot and is never called a security audit.

This file is for any coding agent working on this repo, on anyone's machine. Read it as good defaults:
the developer you're working for can override anything here.

## Run and test

- `npm install`, then `npm run dev` (http://localhost:5173). `npm run votes` starts the vote server
  on port 8787; the dev server proxies `/api` to it. Without it the site works and voting shows as paused.
- Add `?fixtures` to a dev-server address to see the site with 14 made-up listings and pretend votes
  (`=empty`, `=paused`, `=slow`, `=<n>`; see `src/dev/fixtures.ts`). Dev only: none of it is built.
- `npm test` runs the unit tests (vitest); `npm run build` type-checks (site and Node code) and builds to `dist/`.
- `node scripts/listing.ts check --repo owner/name --url https://...` runs the listing check by hand
  (set `GITHUB_TOKEN` to avoid the 60-an-hour limit).

## Where things are

- `listings/*.json`: one file per published listing. Written by the publish bot and the nightly
  re-check, not by hand (the sample listing is the exception until launch).
- `shared/`: code used by the site, the scripts and the server. `listing.ts` is the listing contract
  (type, validation, allowed hosts, status); `votes.ts` the vote API contract; `secrets.ts` key patterns.
- `src/`: the site (Vite + React, no router or UI library). `src/lib/router.ts` is the small History-API
  router (`/`, `/app/<id>`, `/get-listed`, `/about`), `src/lib/listings.ts` loads and orders listings,
  `src/lib/voteState.ts` and `useVotes.tsx` hold vote state, `src/config.ts` has the GitHub links.
  The look lives in `src/styles/` (`tokens.css` first); fonts are self-hosted from `@fontsource-variable`.
- The build also writes `dist/app/<id>/index.html` per listing so a pasted link unfurls with the app's
  own name and picture. Serve `dist/` with `try_files {path} {path}/index.html /index.html` (Caddy).
- `deploy/`: puts a copy on a home server's network only (`bash deploy/deploy.sh ship`, then `proxy`
  once): the site as files behind a shared Caddy, the vote server in a container. Settings in the
  git-ignored `deploy/deploy.env`.
- `scripts/listing.ts`: the bot's command line (`check`, `publish`, `recheck`); logic in `scripts/lib/`.
- `server/`: the vote server (Node's built-in http and SQLite, no dependencies). It also counts
  "Open the app" presses (once per visitor per listing per day) for play counts and Trending.
- The nightly re-check also records `helpIssues` / `firstIssues` (open "help wanted" / "good first
  issue" issues, up to 100), `hasIssues` and `hasDiscussions`. `checkedAt` is when it last *changed*
  something, not when it last ran.
- `.github/ISSUE_TEMPLATE/`: the listing, verify, details (tags and help), report and remove forms
  (remove is handled by hand). A details request changes no code, so it's approved with a plain `/approve`. Field labels must stay in step
  with `LABELS` in `scripts/lib/issue.ts`.
- `.github/workflows/`: CI, the listing check (on issue open/edit), publish (on the repo owner's
  `/approve <commit> <note>` comment, naming the commit they reviewed) and the nightly re-check.
  The repo needs the labels `listing`, `verify`, `details`, `report` and `remove` to exist: issue forms only apply labels
  that exist, and the workflows run only on labelled issues. Set the `SITE_URL` variable for links.

## Ways to hurt yourself here

- Issue text is untrusted. In workflows it reaches scripts only through env vars and files, never
  through `${{ }}` inside a `run:` line.
- What gets published must be what was reviewed: publish re-runs the check at the commit the
  maintainer named in `/approve`, never at the branch's newest commit. Keep logic in `scripts/lib/`
  (tested); workflows only move files, commit and comment.
- The vote server is the only thing strangers can write to. Keep it to votes and open counts; store a
  salted hash of addresses, never the addresses, and never where a visitor came from. The site doesn't send a Turnstile token yet, so leave
  `TURNSTILE_SECRET` unset until it does, or every vote fails.
- Never put a key-shaped string in the repo, tests included: the tests build fake keys at run time.
- The listing check's patterns are a starting point for a person's review, not a security scanner;
  its wording must keep saying so.

## Before you call it done

- `npm test` and `npm run build` pass.
- Run the dev server and look at the home, a listing and the get-listed page on a desktop and a
  phone-sized window, with and without the vote server running.
- After changing the check, run it on a real public repo.

## Rules

- No private data in code, tests or fixtures: no real names, emails, home paths, tokens.
- Don't open a pull request unless the developer asks for one.
