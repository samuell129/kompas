# Open small issues

What is still open from the small issues deferred by code reviews. Status as of 2026-12-10, after the
fix rounds that ended at commit 5ecb201. Each line is the issue, then where it lives. Line numbers
are approximate.

None of these show up in normal use. The 17 a person could notice, the friends-helper issues and the
iCal issues are all fixed.

## Sync and storage

- Every task or project save re-reads every file's header. This gets slow with thousands of files.
  `src/records/records.ts:~30` (`find()` parses all records).
- Every sync emit recounts conflicts by re-reading all records. `src/sync/syncStatus.ts:~74`
  (`countConflicts`).
- New files record their created time in UTC (`Z`), not with the local offset.
  `src/notes/notesService.ts:~71`, `src/model/fixedFile.ts:~39` (`toISOString()`).
- Editing a file may change how its YAML header looks, such as comments, quoting or folding, when
  it was written in Obsidian. `src/model/note.ts` (parse and serialize of extra fields).
- On the web, if the database fails to open the first time, it stays failed until the page is
  reloaded. `src/store/store.web.ts:~6` opens it eagerly; the retry in `src/store/index.ts:~11`
  only covers `openStore`.
- After "keep mine" on a conflict, a pending rename's new title exists only in the conflict copy.
  `src/notes/notesService.ts` (`resolveConflictKeepMine`).
- `store.subscribe` in the file index is never unsubscribed. `src/data/fileIndex.ts:~83`.

## Phone sign-in

- The sign-in failure message doesn't tell "declined" apart from "expired".
  `src/auth/auth.native.ts:~128-160`.
- The token response is untyped: `save(t: any)`. `src/auth/auth.native.ts:~71`.

## Code tidiness

- The header regex is written in two places: `src/sync/decide.ts:~44` and `src/model/note.ts:~17`.
- The local-address checks miss `127.0.0.1`: `src/auth/auth.web.ts:~11`, `helper/src/http.ts:~4`.

## Tooling

- `jest`, `@types/jest` and `jest-expo` are in `dependencies`, but should be in `devDependencies`
  (`package.json`).
- The jest config has no `transformIgnorePatterns`. Watch for this when tests import React Native
  modules (`package.json`).

## Missing tests

- The focus timer's web `localStorage` path.
- A OneDrive folder with a literal `%` in its name. `approotFullPath` decodes the raw name:
  `src/graph/httpGraphClient.ts:~25,~103`.
- A copy-isolation contract test for the graph and store fakes.

## Unclear (need a closer look)

- A record skipped by a full sync scan may not be revisited until the next resync. No text is lost.
  `src/sync/syncPull.ts:~24-29` (`reconcileFullScan`).
- An empty header block (`---`, then `---` on the next line) may be read as plain text, because the
  regex needs a line between the dashes. `src/model/note.ts:~17`.
- A small race when refreshing the sign-in: refresh runs only once at a time, but passes the stored
  token it read before waiting. `src/auth/auth.native.ts:~96-117`.

## Known limits of the latest fixes

- A note save that fails is retried only while the app stays open. If the app is closed while
  saves keep failing, the text is lost.
- Make event remembers an event it created but couldn't link only while the task screen is open.
  If you leave the screen, a later press creates a new event.
- Vitamins that already share a tick key in a file, for example two added in Obsidian, keep
  sharing it.
- An iCal event without a UID gets a new id if the feed's publisher adds or removes an event
  earlier in the feed.
