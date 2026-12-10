# iCal Calendars in Settings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The owner pastes any number of public/secret iCal addresses in Settings → Calendar, and their events show read-only
everywhere Google events show.

**Architecture:** A new owner-only helper route `POST /ical` fetches an address and returns the text. The app parses it with
ical.js, expands repeats per month, and merges the events into the month data the `EventsProvider` already caches. iCal calendars
are a shared setting (`icalCalendars` in `.kompas/settings.md`); their events use calendar ids `ical:<id>`.

**Tech Stack:** Expo SDK 58 (React Native + web), TypeScript, Jest (jest-expo), Cloudflare Worker (`helper/`), ical.js 2.x.

**Spec:** `docs/superpowers/specs/2026-12-10-ical-calendars-design.md`

## Global Constraints

- Branch `stage-3` (the spec builds on Stage 3, not yet merged). TDD: every test runs and fails before its code.
- Addresses never appear in source, logs, request URLs or error bodies. The helper must not `console.*` anything with the address.
- The new helper route is behind the existing owner check (registered in `createHandler`'s `routes`).
- Event times: `YYYY-MM-DD` (all day, `end` = last day) or `YYYY-MM-DD HH:mm`, read in `EVENT_ZONE` (Europe/Prague). Floating
  times are Prague times.
- iCal events are read-only; iCal calendars never appear in "New events go to" or Make event.
- A Google failure must not hide iCal events, and one failing feed must not hide the others.
- Feed text in memory only, reused for 5 minutes (`STALE_MS`). Only expanded month events go into the device cache.
- Dependencies via `npx expo install`. Single quotes, print width 140 (`npx prettier --single-quote --print-width 140 --write
  <changed files>`). `npx tsc --noEmit` and `npx expo lint` clean before done.
- Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Copy (exact): "iCal calendars", "Paste an iCal address (https:// or webcal://)", "Add", "Remove", "Remove <name>?",
  "That address is not an iCal calendar", "Couldn't reach that address", "Already added",
  "Couldn't read this calendar just now.", "From an iCal calendar — read only".

## Review Focus

1. A feed with a weekly event that repeats forever (RRULE without UNTIL/COUNT) → only that month's occurrences, quickly (Task 3).
2. An event in another zone (TZID=America/New_York 09:00) → shows at 15:00 Prague time (Task 3).
3. A moved single occurrence (RECURRENCE-ID) and a cancelled one (EXDATE) → shown moved, not shown (Task 3).
4. Google needs renewing (`google-auth`) while the feeds work → iCal events still show; the status note still says Google
   needs renewing (Task 4).
5. Offline after a good load → the month shows its cached Google and iCal events, not an empty month (Task 4).

---

### Task 1: Helper route `POST /ical`

**Files:**
- Create: `helper/src/ical.ts`
- Modify: `helper/src/index.ts` (register `icalRoute` in the default handler's routes)
- Modify: `tests/helper/fakeFetch.ts` (`Reply` gains `headers?: Record<string, string>`, passed to the `Response`)
- Test: `tests/helper/ical.test.ts` (`/** @jest-environment node */`)

**Interfaces:**
- Produces: `icalRoute: Route` answering `POST /ical` body `{url}` → 200 `{ics: string}` | 400 `{error:'bad-url'}` |
  502 `{error:'ical', reason:'unreachable' | 'not-calendar'}`. Other paths → `null`.

- [ ] **Step 1: Write the failing tests** in `tests/helper/ical.test.ts`, calling `createHandler({ fetch, now, routes: [icalRoute] })`
  with token `good-D1` and env `{ OWNER_DRIVE_ID: 'D1' }` like `routes.test.ts`. Feed address
  `https://calendar.example/secret-abc/basic.ics`:
  - `returns the calendar text` → 200, `{ ics: 'BEGIN:VCALENDAR\r\n…' }`, and the fake saw one GET to that address.
  - `refuses a non-https address` → `http://…` gives 400 `{error:'bad-url'}`; `ftp://…` and `not a url` too.
  - `not a calendar` → a 200 HTML page gives 502 `{error:'ical', reason:'not-calendar'}`.
  - `unreachable` → a 404, and a fetch that throws, each give 502 `{error:'ical', reason:'unreachable'}`.
  - `too large` → a `Content-Length: 6000000` reply, and a body over 5 000 000 characters, give `reason:'unreachable'`.
  - `follows https redirects only` → 302 `Location: https://calendar.example/real.ics` is followed; 302 to `http://…` gives
    `reason:'unreachable'`; more than 5 hops gives `reason:'unreachable'`.
  - `never echoes or logs the address` → for each failing case, the response text does not contain `secret-abc`, and a
    `jest.spyOn(console, 'log'|'error'|'warn')` was never called.
  - `owner only` → token `good-OTHER` gives 403 and the feed is never fetched.
  - `GET /ical` → 404 `not-found` (only POST is the route).
- [ ] **Step 2: Run** `npx jest tests/helper/ical.test.ts` — Expected: FAIL, cannot find module `helper/src/ical`.
- [ ] **Step 3: Implement `icalRoute`** in `helper/src/ical.ts`: parse the JSON body, `new URL()` and require `https:`; fetch with
  `redirect: 'manual'` and an `AbortSignal.timeout(10_000)`, following up to 5 `3xx` `Location`s that are `https:`; refuse by
  `Content-Length` > 5 000 000 or text length > 5 000 000; check `text.trimStart().startsWith('BEGIN:VCALENDAR')`. Wrap all
  failures in one `catch` that answers `reason:'unreachable'` without the error's message. Register it in `index.ts`.
- [ ] **Step 4: Run** `npx jest tests/helper` — Expected: PASS (all helper tests).
- [ ] **Step 5: Commit** `feat(helper): owner-only iCal fetch route`.

### Task 2: The `icalCalendars` setting

**Files:**
- Modify: `src/settings/sharedSettings.ts`
- Test: `tests/settings/sharedSettings.test.ts`

**Interfaces:**
- Produces:
  - `interface IcalCalendar { id: string; url: string; name: string; color: string; show: boolean; area?: Area['id'] }`
  - `SharedSettings.icalCalendars: IcalCalendar[]` (default `[]`), read with the `list()` check `isStr(id, url, name, color)` and
    boolean `show`.
  - `ICAL_PREFIX = 'ical:'`; `icalCalendarId(c: IcalCalendar): string` → `'ical:' + c.id`.
  - `normalizeIcalUrl(text: string): string | null` — trims; `webcal://` → `https://`; returns `null` unless the result parses
    as an `https:` URL.
  - `ICAL_COLORS: readonly string[]` (8 colours, builder's choice, readable on both themes) and
    `nextIcalColor(used: IcalCalendar[]): string` — the first unused, else cycles by `used.length`.
  - `areaOfCalendar(s: SharedSettings, calendarId: string): Area['id'] | undefined` — `ical:` ids look in `icalCalendars`,
    others in `calendars`.
  - `hiddenCalendarIds(s: SharedSettings): string[]` — Google ids with `show: false` plus `ical:<id>` of hidden iCal calendars.

- [ ] **Step 1: Write the failing tests:**
  - `icalCalendars defaults to []` and `a wrongly typed icalCalendars reads as []` (e.g. `[{ id: 1 }]`).
  - `normalizeIcalUrl`: `'  webcal://x.example/a.ics '` → `'https://x.example/a.ics'`; `'https://x.example/a.ics'` unchanged;
    `'http://x.example/a.ics'`, `'x.example/a.ics'`, `''` → `null`.
  - `nextIcalColor([])` → `ICAL_COLORS[0]`; with the first two used → `ICAL_COLORS[2]`; with all 8 used → `ICAL_COLORS[0]`.
  - `areaOfCalendar`: `'ical:a'` → the iCal calendar's area; `'g1'` → the Google choice's area; unknown → `undefined`.
  - `hiddenCalendarIds` → `['g2', 'ical:b']` for a hidden Google `g2` and hidden iCal `b`.
- [ ] **Step 2: Run** `npx jest tests/settings/sharedSettings.test.ts` — Expected: FAIL (exports missing).
- [ ] **Step 3: Implement** the interfaces above in `sharedSettings.ts`.
- [ ] **Step 4: Run** the same — Expected: PASS.
- [ ] **Step 5: Commit** `feat(settings): iCal calendars setting`.

### Task 3: Parse and expand a feed

**Files:**
- Run: `npx expo install ical.js` (2.x; Jest takes its CJS build via `exports.require`)
- Create: `src/calendar/ical.ts`
- Modify: `src/calendar/event.ts` (`CalEvent.readOnly?: true`; export the Prague formatter as `pragueTime(date: Date): string`
  returning `YYYY-MM-DD HH:mm`, and use it in `fromGoogle`)
- Test: `tests/calendar/ical.test.ts` (fixtures as inline strings, CRLF lines)

**Interfaces:**
- Produces:
  - `icalName(text: string): string | null` — `X-WR-CALNAME`, else `null`; `null` for text that does not parse.
  - `icalEvents(text: string, calendarId: string, color: string, from: string, to: string): CalEvent[]` — every occurrence
    overlapping the days `[from, to)` (`YYYY-MM-DD`), each with `calendarId`, `color`, `readOnly: true`, `title` (SUMMARY, else
    `'(no title)'`), `location`, `description`; `id` = `UID` for a one-off event, `` `${UID}~${start}` `` for an occurrence of a
    repeating one. Returns `[]` for text that does not parse (never throws).

- [ ] **Step 1: Write the failing tests:**
  - `reads the calendar name` → `'Family'`; `no name → null`; `garbage → null`.
  - `a timed event in UTC` (`DTSTART:20261215T080000Z`, `DTEND:…T090000Z`) → `start '2026-12-15 09:00'`, `end '2026-12-15 10:00'`,
    `allDay false`, `readOnly true`.
  - `a zoned event` (`TZID=America/New_York` 09:00 with its VTIMEZONE) → `'2026-12-15 15:00'` (Review Focus 2).
  - `a floating time is Prague` (`DTSTART:20261215T090000`) → `'2026-12-15 09:00'`.
  - `an all-day event` `DTSTART;VALUE=DATE:20261224`, `DTEND;VALUE=DATE:20261227` → `start '2026-12-24'`, `end '2026-12-26'`,
    `allDay true`; one without DTEND → `end` = `start`.
  - `a weekly event forever` (`RRULE:FREQ=WEEKLY`, starting 2020-01-06) for `from '2026-12-01'`, `to '2027-01-01'` → exactly the
    5 Mondays of December 2026, ids `'<uid>~2026-12-07 10:00'` …, and the test finishes in under 1 s (Review Focus 1).
  - `EXDATE removes an occurrence` and `RECURRENCE-ID moves one` (Review Focus 3).
  - `an event overlapping the range start` (Nov 30 → Dec 2) is included; one ending exactly at `from` 00:00 is not.
  - `garbage → []`.
- [ ] **Step 2: Run** `npx jest tests/calendar/ical.test.ts` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `src/calendar/ical.ts` with `ICAL.parse` / `ICAL.Component` / `ICAL.Event`; register each VTIMEZONE
  with `ICAL.TimezoneService`; for repeating events use `event.iterator()` and stop at the first occurrence starting at or after
  `to` (iterate from DTSTART; also stop after 5 000 steps), and take `event.getOccurrenceDetails()` so RECURRENCE-ID overrides
  apply. Zoned and UTC times → `pragueTime(time.toJSDate())`; floating times → their own wall-clock fields. All-day end = DTEND
  date minus one day (`addDays`).
- [ ] **Step 4: Run** `npx jest tests/calendar` — Expected: PASS (`event.test`, `eventZone.test` still green after `pragueTime`).
- [ ] **Step 5: Commit** `feat(calendar): read iCal feeds`.

### Task 4: Load feeds in the provider

**Files:**
- Modify: `src/calendar/helperClient.ts` (`HelperErrorKind` gains `'not-calendar' | 'unreachable'`; `ical(url): Promise<string>`)
- Create: `src/calendar/feedCache.ts`
- Modify: `src/calendar/EventsProvider.tsx`
- Test: `tests/calendar/helperClient.test.ts`, `tests/calendar/feedCache.test.ts`, `tests/calendar/eventsProvider.test.tsx`

**Interfaces:**
- Consumes: Task 2 (`icalCalendarId`, `hiddenCalendarIds`), Task 3 (`icalEvents`).
- Produces:
  - `HelperClient.ical(url: string): Promise<string>` — `POST /ical` `{url}` → the `ics` text; a 502 with
    `reason:'not-calendar'` throws `HelperError('not-calendar')`, `reason:'unreachable'` throws `HelperError('unreachable')`.
  - `createFeedCache(fetchText: (url: string) => Promise<string>, now = Date.now): { get(url: string): Promise<string>; forget(url: string): void }`
    — one in-flight fetch per url shared by callers; a text younger than `STALE_MS` is reused; a failure is not kept.
  - `mergeMonth(prev: CalEvent[], google: CalEvent[] | null, ical: CalEvent[] | null): CalEvent[]` (exported from
    `EventsProvider.tsx`) — a `null` side keeps `prev`'s events of that side (`ical:` ids vs the rest).
  - `useIcalStatus(): Record<string, 'ok' | 'failed'>` keyed by `IcalCalendar.id`.
  - `hidden` now comes from `hiddenCalendarIds(settings)`.

- [ ] **Step 1: Write the failing tests:**
  - helperClient: `ical posts the address in the body` (method POST, path `/ical`, body `{"url":"https://…"}`, URL has no
    address) and returns the text; `not-calendar` / `unreachable` kinds.
  - feedCache: `two gets at once fetch once`; `a get within 5 minutes reuses the text`; `after 5 minutes fetches again`;
    `a failure is not kept`.
  - mergeMonth: `google null keeps old google events, takes new ical`; `ical null keeps old ical events`; `both null = prev`.
  - provider: `iCal events show beside Google events` (fake client with one Google event and one feed); `Google failing with
    google-auth still shows the iCal events and status google-auth` (Review Focus 4); `one failing feed leaves the other`, with
    `useIcalStatus()` `{ a: 'failed', b: 'ok' }` and `a`'s previously cached events still shown; `a hidden iCal calendar is not fetched`; `a feed is fetched once for three
    months`; `offline after a good load keeps both kinds of cached events` (Review Focus 5); `no helper → no feed fetched`.
- [ ] **Step 2: Run** `npx jest tests/calendar/helperClient.test.ts tests/calendar/feedCache.test.ts tests/calendar/eventsProvider.test.tsx`
  — Expected: FAIL (new exports missing).
- [ ] **Step 3: Implement.** In `load(month)`, run the Google part and the iCal part with `Promise.allSettled`; the iCal part
  maps each shown `icalCalendars` entry through `feedCache.get(url)` then `icalEvents(text, icalCalendarId(c), c.color, from, to)`,
  recording per-feed `ok`/`failed`. The iCal side passed to `mergeMonth` is the new events of the feeds that worked plus the
  previous events (from `prev`) of the feeds that failed, so a failing feed keeps its cached events. Google failure sets `status`
  as today (and passes `null` as the Google side); if the Google part succeeded, `status` = `'live'`.
  Write the merged month to the cache. The settings' `icalCalendars` key (ids + urls + show) joins `hiddenKey` so a change reloads.
- [ ] **Step 4: Run** `npx jest tests/calendar` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(calendar): load iCal calendars beside Google`.

### Task 5: Settings → iCal calendars

**Files:**
- Modify: `src/settings/CalendarSettings.tsx`
- Test: `tests/settings/calendarSettings.test.tsx`

**Interfaces:**
- Consumes: Task 2 (`IcalCalendar`, `normalizeIcalUrl`, `nextIcalColor`), Task 3 (`icalName`), Task 4 (`client.ical`,
  `useIcalStatus`).

- [ ] **Step 1: Write the failing tests** (the section shows when `client` exists, whatever the Google status):
  - `adds a calendar`: typing `webcal://x.example/a.ics` and pressing "Add" calls `client.ical('https://x.example/a.ics')` and
    saves `icalCalendars: [{ id: <any string>, url: 'https://x.example/a.ics', name: 'Family', color: ICAL_COLORS[0], show: true }]`;
    the field empties.
  - `name falls back to the host` → `'x.example'` when the feed has no X-WR-CALNAME.
  - `refuses a bad address` → `'http://x'` shows "Paste an iCal address (https:// or webcal://)" as the error, nothing fetched.
  - `not a calendar` / `unreachable` → "That address is not an iCal calendar" / "Couldn't reach that address", nothing saved.
  - `already added` → the same address again shows "Already added", nothing fetched.
  - `the address is not shown` → after adding, no text contains `x.example/a.ics`.
  - `show switch and area chips` save `show`/`area` on that entry only (accessibility labels `Show <name>`, `<name>: Work`).
  - `remove asks first` → "Remove" then confirming "Remove Family?" saves the list without it; cancelling keeps it.
  - `a failed feed shows the note` "Couldn't read this calendar just now." when `useIcalStatus()` says `failed`.
- [ ] **Step 2: Run** `npx jest tests/settings/calendarSettings.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** the section below the Google list (layout per the spec's sketch). Use the app's existing confirm
  dialog pattern for "Remove <name>?" (as `ScopeDialog`/delete confirmations do). New ids: 8 random base-36 characters.
- [ ] **Step 4: Run** `npx jest tests/settings` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(settings): add and manage iCal calendars`.

### Task 6: Read-only event screen, legend, areas; check

**Files:**
- Modify: `src/calendar/EventScreen.tsx`, `src/calendar/CalendarScreen.tsx`, `src/today/cards.tsx`
- Modify: `docs/superpowers/2026-12-08-stage-3-check.md` (append an "iCal calendars" device check)
- Test: `tests/calendar/eventScreen.test.tsx`, `tests/calendar/month.test.tsx`, `tests/ui/agenda.test.tsx`

**Interfaces:**
- Consumes: Task 2 (`areaOfCalendar`, `icalCalendarId`), Task 3 (`CalEvent.readOnly`).

- [ ] **Step 1: Write the failing tests:**
  - eventScreen: `an iCal event is read only` → for an event with `calendarId 'ical:a'`, `readOnly: true`, the title shows, the
    note "From an iCal calendar — read only" shows, and there is no Save, Delete or scope button, even while `canEdit` is true.
    Its route params `cal 'ical:a'`, `id 'uid@x/2026-12-07 10:00'` find it.
  - month: `the legend lists iCal calendars` → `legend-ical:a` with its name; a hidden one is not listed.
  - month: `the area filter uses iCal areas` → with area Work chosen, an event of an iCal calendar whose area is `work` shows,
    one with `personal` does not.
  - agenda: `iCal events are filtered by area` the same way.
- [ ] **Step 2: Run** `npx jest tests/calendar/eventScreen.test.tsx tests/calendar/month.test.tsx tests/ui/agenda.test.tsx` —
  Expected: FAIL.
- [ ] **Step 3: Implement:** EventScreen treats `event.readOnly` as not editable with that note; CalendarScreen's `areaOf` and
  `cards.tsx`'s `areaOf` call `areaOfCalendar(settings, id)`; the legend adds shown `icalCalendars` after Google's (id
  `icalCalendarId(c)`, `c.name`, `c.color`). Append the device check to the check doc: add a real public calendar (e.g. Google's
  Czech holidays address), see it on Month/Today/Home on phone and web, hide it, remove it.
- [ ] **Step 4: Run** `npx jest` then `npx tsc --noEmit` then `npx expo lint` — Expected: all suites pass; no type or lint errors.
- [ ] **Step 5: Commit** `feat(calendar): iCal events read-only, in legend and area filters`.
