# liftoff

A website that helps new builders get their app online: scripted checks on their repo, a step-by-step
launch plan (where to go, what to do, what to ask their own AI), and a showcase of live apps.
It doesn't host apps, register domains or take payments. Everything runs in the visitor's browser:
there is no server.

This file is for any coding agent working on this repo, on anyone's machine. Read it as good defaults:
the developer you're working for can override anything here.

## Run and test

- `npm install`, then `npm run dev` (http://localhost:5173; `?repo=owner/name` runs a check on load).
- `npm test` runs the unit tests (vitest); `npm run build` type-checks and builds to `dist/`.

## Where things are

- `src/lib/github.ts`: reads a public repo (one GitHub API call for the file list, files from
  raw.githubusercontent.com). `src/lib/checks.ts`: stack detection and the scripted checks.
  `src/lib/plan.ts`: the launch plan, hosts and registrars. `src/showcase.ts`: launched apps.
- `src/styles/`: `tokens.css` and `base.css` come from the Hallmark design skill (Sticker theme);
  `app.css` is the page. Colours and fonts go through tokens only.

<!-- The exact commands. -->

## Ways to hurt yourself here

- Never put a key-shaped string in the repo, tests included: the tests build fake keys at run time.
- Unauthenticated GitHub API calls are limited to 60 an hour per address; a check must stay at one call.
- Click paths in `plan.ts` describe other companies' dashboards and go stale; when you change them,
  set that host's `lastWalked` only if a person actually walked the steps.

<!-- What an agent could break that isn't obvious from the code, on whoever's machine it runs: live
     data, players' or users' saves, running services, anything that must not be killed or
     overwritten. Not the maintainer's own push or release habits: those go in CLAUDE.local.md. -->

## Before you call it done

- `npm test` and `npm run build` pass.
- Run the dev server and check a real public repo of each supported kind (a plain HTML site and a
  Vite + React app), plus a missing repo for the error state, on a desktop and a phone-sized window.

<!-- Every surface a change must reach (CLI, UI, service, docs), and how it's checked for real. -->

## Rules

- No private data in code, tests or fixtures: no real names, emails, home paths, tokens.
- Don't open a pull request unless the developer asks for one.
