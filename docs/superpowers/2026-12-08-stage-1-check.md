# Stage 1 check: Home, Today, Habits, Settings and Inbox

Plan: `docs/superpowers/plans/2026-12-08-stage-1-base.md`. Branch `stage-1`, not deployed yet.

## Verified on the PC (local web app, 8 December 2026)

The local web app holds the owner's real data and syncs it to OneDrive, so screens were **looked at,
not clicked**: nothing was ticked, typed, archived or deleted there. Every write path below is covered
by an automated test instead (`npx jest`: 407/407, run twice with default parallelism after raising `testTimeout` to 15 s; `npx tsc --noEmit` and `npx expo lint` clean).

| Screen | Seen in the browser | Writes covered by tests |
|---|---|---|
| Home | PC (1400 wide) matches `home2-pc.png`: three columns, clock, round buttons with the Inbox badge; phone (402 wide) matches `home2-iphone.png`, one column | midnight rollover of date, greeting and today's circle; calendar day → `/day/<key>`; week number and month name → `/later`; Inbox badge; collection tiles and stages; Today button |
| Today | today and 30 November, phone one column, PC two columns; "not started yet"; ring with 7 arcs starting at 12 o'clock | tick + "how" text; weight "80,5" → 80.5, empty deletes; journal answer saved when leaving at once; ‹ › Today; vitamins "2 of 9"; opening a day creates no file |
| Habits | Today ring, week grid, December calendar of rings, 2026 heat map with legend | week grid ticks a past day, refuses a future one; retired habit's past tick shows; ‹ week; period % from started days only; shades |
| Settings | habit editor (icon, name, 7 colours, how label, ↑ ↓, Retire), journal questions, vitamins; "‹ Home" above the title on a narrow window | rename keeps id; retire hides from today and Restore brings back; "Read" twice → `read`, `read-2`; move; question edit keeps id; vitamin remove/add |
| Inbox | "N to go through", rows with Make note / Archive / Delete | link saves `url` and shows the domain; Archive + Undo; Delete happens only after 5 s, Undo keeps the file; search from 7 items; "Inbox zero"; "Not saved: …" keeps the text |
| Conflicts | — | a day conflict lists `weight: 80` / `weight: 81` |

Found and fixed on the way (each with a test that failed first):
- The file index's first load didn't tell screens that were already listening, so a cold start could
  show default settings until the next change.
- The clock ticked a minute after the screen opened instead of on the minute.

## The owner's check on the real devices (after a deploy, only with the owner's go-ahead)

Reload the installed web app twice after a deploy (the service worker keeps the old version once).

1. **Two devices, one day (spec risk 1).** Turn both devices offline (iPhone: airplane mode; PC: Wi-Fi off).
   - iPhone: tick **Bible**, tick vitamin **Vitamin D**, answer journal question 1.
   - PC: tick **Journal**, tick vitamin **Omega 3**, answer journal question 2, and **untick** a habit
     that was ticked before going offline.
   - Go online and sync both (Settings → Sync now on each, then once more on the first).
   - Expect: one `days/2026-12-…md`, every tick and both answers on both devices, the untick kept,
     **no** conflict.
2. **A real clash.** Offline again: Weight **80** on the iPhone, **81** on the PC. Sync both.
   - Expect: one conflict copy; Settings → Conflicts shows `weight: 80` under the current version and
     `weight: 81` under the copy. Keep one; the other is gone and the day shows the kept weight.
3. **Phone look.** Home: bottom bar not covered, round buttons top right, calendar and cards fold;
   Today: number keyboard for weight/sleep/steps; Inbox/Notes/Settings show "‹ Home".
4. **Midnight.** Leave Home open across midnight: the date, the greeting and the red circle move on.
