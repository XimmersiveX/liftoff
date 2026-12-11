# Contributing

liftoff is a small project with one maintainer. What helps most is hearing where it goes wrong: a
listing check that misread a repo, a page that breaks on your phone or browser, wording that
confuses a maker trying to get listed.

**Want your app listed?** That isn't a pull request: [open a listing
request](https://github.com/XimmersiveX/liftoff/issues/new?template=listing.yml). Listing files are
written by the bot, never by hand.

## Report a bug

[Open an issue](https://github.com/XimmersiveX/liftoff/issues) and include:

- What you did, what you expected, and what happened instead.
- The page's address, your browser and device, and a screenshot if it's something you can see.
- For the listing bot: the issue it answered, and what in its comment was wrong.

Search the open issues first. If yours is there, add what you saw to it instead of opening a new one.

To report a listing (something suspicious, broken or not what it says), use the "Report" link on its
page, not a bug report.

## Ideas and features

Open an issue that describes the problem before writing code. liftoff stays small on purpose (no
server, no accounts, nothing strangers can write to but GitHub), so a feature may be turned down even
when it works well. Asking first saves your time.

## Pull requests

- **Fix one problem.** Include everything that fix needs (code, tests, README), and nothing else.
  Cleanups, refactors and a second fix go in their own pull requests.
- **Show that it works.** Say how you found the bug, how you checked the fix for real, and what you
  saw. "Tests pass" isn't enough on its own. For anything you can see, add a before and after
  screenshot to the pull request (the dev server's `?fixtures` gives a full shelf to try it on).
  Don't commit them.
- **Run the tests:** `npm test` and `npm run build` must pass. After changing the listing check, run
  it on a real public repo: `node scripts/listing.ts check --repo owner/name --url https://...`.
- **No private data** in code, tests or fixtures: no real names, emails, paths or tokens, and no
  key-shaped strings (the tests build fake keys at run time).
- **Written with an agent?** That's fine. Say which one, and check its work yourself before you open
  the pull request. `AGENTS.md` has what an agent needs to know about this repo.

A pull request that follows all of this can still be closed. It isn't owed a merge, but it will get an
answer.

## License

By contributing, you agree that your work is released under the [MIT license](LICENSE).
