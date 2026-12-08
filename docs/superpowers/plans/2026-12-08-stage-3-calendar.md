# Stage 3 — Calendar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Google Calendar events shown and edited in Kompas (Calendar month and week, an Event screen, Today, Home), tasks turned into events, and the verse of the day filled in automatically, all through a small helper of the owner's own.

**Architecture:** A Cloudflare Worker in `helper/` (no dependencies) is the only server. It checks that each request carries the owner's Microsoft token, then calls the Google Calendar API v3 with a refresh token kept as a Worker secret, and fetches bible.com for the verse. The app talks to it through `src/calendar/helperClient.ts`; events live in a per-device cache (never in OneDrive) shared by an `EventsProvider`. All date maths for events (Google ↔ local, all-day end days, holidays, layout) are pure functions in `src/calendar/`.

**Tech Stack:** Expo SDK 58, Expo Router, React Native Web, TypeScript, Jest (jest-expo, RNTL v14), Cloudflare Workers (deployed by the owner with `npx wrangler@4`).

**Spec:** `docs/superpowers/specs/2026-12-08-kompas-life-screens-design.md`: sections 6 (helper), 7 (verse), 8.0 (Calendars, Bank holidays), 8.2 (Home), 8.3 (Today Agenda), 8.5 (Make event), 8.10 (Calendar), 10 (stage 3), 11 risks 3 and 4.

## Global Constraints

- **Gate:** start Task 1 only after the owner has done Stage 2's device check (`docs/superpowers/2026-12-08-stage-2-check.md`). Stage 10 of the spec: "Each stage is usable on its own and is checked on the PC and the iPhone before the next."
- Branch `stage-3` off `main`. Push, merge, deploy and Worker deploys only with the owner's go-ahead each time.
- **Claude never enters passwords, keys, tokens or client secrets** (spec 6). Every account, secret and approval step is the owner's, written as a guide in `docs/calendar-helper-setup.md`.
- Google scopes exactly `https://www.googleapis.com/auth/calendar.events` and `https://www.googleapis.com/auth/calendar.calendarlist.readonly`.
- Only the owner may use the helper: every route except `/oauth/*` and `OPTIONS` needs `Authorization: Bearer <Microsoft token>` whose app-folder drive id equals the secret `OWNER_DRIVE_ID`.
- CORS allows exactly `https://samuell129.github.io` and `http://localhost:8081`.
- Google stays the source of truth. Events are cached per device (localStorage on web, memory elsewhere), never written to OneDrive.
- Editing events needs a connection; when not live, edit buttons are disabled and say **"Editing events needs a connection"**.
- Repeating events: change or delete asks **"This event / All events"**; deleting asks for confirmation naming what goes, e.g. **"Delete all 52 events of Sunday service?"**.
- Make event copies once and stores `eventId` (and `eventCalendar`, see Task 10) on the task; a task with an `eventId` is not drawn on calendars or agendas.
- Times: events are created in time zone `Europe/Prague`. In the app an event's `start`/`end` use the tasks' format: `YYYY-MM-DD` (all day) or `YYYY-MM-DD HH:mm` (local).
- Week grid 07:00–21:00, growing to fit the day's earliest and latest event. Month grid starts Monday, has week numbers.
- Bank holidays CZ and SK, computed in code (with Easter), shown in red with their name on every calendar.
- Verse: translation from the shared setting `verseTranslation` (default `509`); saved to the day file field `verse` as `„text“ Reference`; never overwrites a verse already there.
- Interface English; single quotes, print width 140 (`npx prettier --single-quote --print-width 140 --write <file>` only on files you change). `npx tsc --noEmit` and `npx expo lint` clean before a task is done.
- Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Never write test data into the owner's local web app (it syncs to their OneDrive); browser checks only look.

## Review Focus

1. **Summer/winter time:** an event at 09:00 in Prague on 25 Oct 2026 or 29 Mar 2026 shows at 09:00, and one created at 09:00 is stored at 09:00 Prague time (Task 4 test with `TZ=Europe/Prague`).
2. **All-day end day:** Google's all-day `end.date` is the day after; a 3-day all-day event covers exactly 3 cells in Month and Week, and saving it back does not grow it by a day (Task 4 and Task 7 tests).
3. **Expired Microsoft token:** the helper answers 401; the client asks for a fresh token once (`getAccessToken(true)`) and retries before giving up (Task 5 test).
4. **Google approval gone** (risk 3: revoked or expired refresh token): the helper answers 502 `{ error: 'google-auth' }`; the app says **"Google access needs renewing — see Settings"**, keeps the cached events and does not call itself offline (Task 2 and Task 5 tests).
5. **Offline with a cache:** events last loaded still show with **"Offline — events from <HH:mm>"**, edits are disabled, and a later successful load replaces the cache (Task 5 test).

---

## File Structure

| File | Responsibility |
|---|---|
| `helper/src/index.ts` | Worker entry: CORS, routing, owner check, error shape |
| `helper/src/owner.ts` | Microsoft token → drive id check, with a cache until expiry |
| `helper/src/google.ts` | Access token from the refresh token; calendar list; events list/create/patch/delete; series count |
| `helper/src/verse.ts` | Port of obsidian_glass `server/verse.js` |
| `helper/src/oauth.ts` | One-time `/oauth/start` and `/oauth/callback` pages, closed once the refresh token is set |
| `helper/wrangler.toml`, `helper/README.md` | Worker config; how to deploy |
| `docs/calendar-helper-setup.md` | The owner's step-by-step setup guide |
| `src/calendar/event.ts` | `CalEvent`, Google ↔ local conversion |
| `src/calendar/holidays.ts` | CZ and SK holidays with Easter |
| `src/calendar/layout.ts` | Events on a day, month cells, week bars, overlap columns, hour range |
| `src/calendar/helperClient.ts` | HTTP client for the helper (token, retry, error kinds) |
| `src/calendar/eventCache.ts` | Per-month cache on this device |
| `src/calendar/EventsProvider.tsx` | Shared events state: `useMonths`, `refresh`, `status`, `client` |
| `src/calendar/CalendarScreen.tsx`, `MonthView.tsx`, `WeekView.tsx`, `DayPanel.tsx`, `DayTimeline.tsx` | The Calendar screen |
| `src/calendar/EventScreen.tsx`, `ScopeDialog.tsx` | View, create, edit and delete an event |
| `src/calendar/useVerse.ts` | Fill today's verse |
| `src/settings/CalendarSettings.tsx` | Settings → Calendar |
| `app/(tabs)/calendar.tsx`, `app/event/new.tsx`, `app/event/[cal]/[id].tsx` | Routes |

---

### Task 1: Helper skeleton — routing, CORS and the owner check

**Files:**
- Create: `helper/src/index.ts`, `helper/src/owner.ts`, `helper/wrangler.toml`, `helper/README.md`
- Test: `tests/helper/owner.test.ts`, `tests/helper/routes.test.ts` (both start with `/** @jest-environment node */`)

**Interfaces:**
- Produces:
  ```ts
  export interface Env { OWNER_DRIVE_ID?: string; GOOGLE_CLIENT_ID?: string; GOOGLE_CLIENT_SECRET?: string; GOOGLE_REFRESH_TOKEN?: string }
  export function createHandler(deps?: { fetch?: typeof fetch; now?: () => number }): (req: Request, env: Env) => Promise<Response>
  export function createOwnerCheck(fetchFn: typeof fetch, now: () => number): (token: string, env: Env) => Promise<'owner' | 'not-owner' | 'bad-token' | 'not-set-up'>
  export const ALLOWED_ORIGINS = ['https://samuell129.github.io', 'http://localhost:8081'];
  export function json(body: unknown, status: number, origin: string | null): Response
  ```
  Errors are always JSON `{ error: string }`. `default export { fetch: createHandler() }` for Workers.

- [ ] **Step 1: Write the failing tests**

  `owner.test.ts`, with a fake `fetch` standing in for Graph `GET https://graph.microsoft.com/v1.0/me/drive/special/approot` (answers `{ parentReference: { driveId } }`):
  - `'the owner's token passes'`: driveId `'D1'`, env `OWNER_DRIVE_ID: 'D1'` → `'owner'`.
  - `'another account is refused'`: driveId `'D2'` → `'not-owner'`.
  - `'Graph answering 401 means a bad token'` → `'bad-token'`.
  - `'without OWNER_DRIVE_ID nothing passes'` → `'not-set-up'`.
  - `'a checked token is not checked again for 10 minutes'`: two calls with the same token → Graph called once; at `now + 10 min + 1 ms` → called twice.

  `routes.test.ts`:
  - `'OPTIONS from the app's origin gets CORS headers'`: `Access-Control-Allow-Origin: https://samuell129.github.io`, methods `GET, POST, PATCH, DELETE, OPTIONS`, headers `Authorization, Content-Type`.
  - `'another origin gets no CORS header'`.
  - `'no token → 401 { error: "no-token" }'`; `'another account → 403 { error: "not-owner" }'`; `'bad token → 401 { error: "bad-token" }'`.
  - `'GET /whoami with a token and no OWNER_DRIVE_ID returns that token's drive id'` → 200 `{ driveId: 'D1' }` (setup aid); `'GET /whoami once OWNER_DRIVE_ID is set → 404'`.
  - `'an unknown path → 404 { error: "not-found" }'`.

- [ ] **Step 2: Run them to see them fail**

  Run: `npx jest tests/helper`
  Expected: FAIL, cannot find module `../../helper/src/owner`.

- [ ] **Step 3: Implement `owner.ts` and `index.ts`**

  Cache key: the token itself in a `Map<string, number>` (expiry ms), 10 minutes, cleared when over 100 entries. The owner check runs before every route except `OPTIONS` and `/oauth/*`. `wrangler.toml`: `name = "kompas-helper"`, `main = "src/index.ts"`, `compatibility_date = "2026-12-01"`, no KV. `README.md`: deploy with `npx wrangler@4 deploy` from `helper/`; the secrets list.

- [ ] **Step 4: Run them to see them pass**

  Run: `npx jest tests/helper` — Expected: PASS. Then `npx tsc --noEmit` — clean (if the Worker's `export default` needs types, type it as `{ fetch(req: Request, env: Env): Promise<Response> }`).

- [ ] **Step 5: Commit** — `feat(helper): worker skeleton with CORS and the owner check`

---

### Task 2: Helper — Google Calendar routes

**Files:**
- Create: `helper/src/google.ts`
- Modify: `helper/src/index.ts`
- Test: `tests/helper/google.test.ts`

**Interfaces:**
- Consumes: `createHandler`, `Env`, `json` (Task 1).
- Produces (routes; all bodies JSON):
  - `GET /calendars` → `{ calendars: { id: string; name: string; color: string; primary: boolean }[] }` (from `calendarList`, `backgroundColor`).
  - `GET /events?from=YYYY-MM-DD&to=YYYY-MM-DD&calendars=<id>,<id>` → `{ events: GoogleEvent[] }`, `to` exclusive, `singleEvents=true`, `orderBy=startTime`, `timeMin`/`timeMax` at Prague midnight, each event with `calendarId` added; all pages followed.
  - `POST /events` body `{ calendarId, event: GoogleEventInput }` → `{ event: GoogleEvent }`.
  - `PATCH /events/:calendarId/:eventId` body `{ scope: 'this' | 'all', event: GoogleEventInput }`.
  - `DELETE /events/:calendarId/:eventId?scope=this|all` → 204.
  - `GET /events/:calendarId/:eventId/series` → `{ title: string; count: number | null }` (`null` when the series has more than 2500 instances or no end).
  ```ts
  export interface GoogleTime { date?: string; dateTime?: string; timeZone?: string }
  export interface GoogleEvent { id: string; calendarId: string; summary?: string; start: GoogleTime; end: GoogleTime; location?: string; description?: string; recurringEventId?: string; htmlLink?: string }
  export type GoogleEventInput = Partial<Pick<GoogleEvent, 'summary' | 'start' | 'end' | 'location' | 'description'>>;
  ```
  Path segments are `encodeURIComponent`-ed both ways (calendar ids contain `@` and `#`).

- [ ] **Step 1: Write the failing tests** (fake fetch records every request; owner check passes)
  - `'the access token comes from the refresh token and is reused until 60 s before it expires'`: POST `https://oauth2.googleapis.com/token` with `grant_type=refresh_token`; two routes → one token call.
  - `'Google refusing the refresh token → 502 { error: "google-auth" }'` (token endpoint answers 400 `invalid_grant`).
  - `'GET /events lists both calendars, follows nextPageToken, adds calendarId'`.
  - `'GET /events asks Google for 2026-12-01T00:00:00+01:00 to 2027-01-01T00:00:00+01:00'` for `from=2026-12-01&to=2027-01-01`, and `+02:00` for a July range.
  - `'PATCH scope this patches the instance; scope all patches recurringEventId'`: the instance `{ id: 'abc_20261213', recurringEventId: 'abc' }` (read first with GET) → scope all sends `PATCH …/events/abc`.
  - `'PATCH scope all with new times keeps the series' first day and applies the new times'`: master starts `2026-01-04T10:00:00+01:00`, new instance times `11:30–12:30` on `2026-12-13` → master gets `2026-01-04T11:30:00` / `2026-01-04T12:30:00`, `timeZone: 'Europe/Prague'`.
  - `'DELETE scope all deletes the series'`; `'DELETE of a missing event → 404 { error: "gone" }'` (Google 404 and 410 both).
  - `'series of 52 instances → { title: "Sunday service", count: 52 }'`; `'a nextPageToken → count null'`.
  - `'GET /calendars maps backgroundColor and primary'`.

- [ ] **Step 2: Run them** — `npx jest tests/helper/google` — Expected: FAIL (routes answer 404).

- [ ] **Step 3: Implement `google.ts`**

  Prague midnight for a day: build `YYYY-MM-DDT00:00:00` and find the offset with `Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Prague', timeZoneName: 'longOffset' })`. Google errors other than auth and 404/410 → 502 `{ error: 'google', status }`.

- [ ] **Step 4: Run** `npx jest tests/helper` — PASS; `npx tsc --noEmit` clean.

- [ ] **Step 5: Commit** — `feat(helper): Google Calendar routes`

---

### Task 3: Helper — verse of the day, one-time Google approval, the owner's setup guide

**Files:**
- Create: `helper/src/verse.ts`, `helper/src/oauth.ts`, `docs/calendar-helper-setup.md`
- Modify: `helper/src/index.ts`
- Test: `tests/helper/verse.test.ts`, `tests/helper/oauth.test.ts`

**Interfaces:**
- Produces: `GET /verse?version=509` → `{ verse: string; url: string }` or 502 `{ error: 'verse', message }`; `GET /oauth/start` → 302 to Google; `GET /oauth/callback?code=…` → an HTML page.
  ```ts
  export function verseOfTheDay(version: string, get: (url: string) => Promise<string>, today: string): Promise<{ verse: string; url: string }>
  ```

- [ ] **Step 1: Write the failing tests**

  `verse.test.ts` (pages as fixture strings, no network):
  - `'reads the reference from the verse-of-the-day page and the text from the verse page'`: day page contains `/bible/509/JHN.14.27.CSP`; verse page has `og:description` `Pokoj vám zanechávám…` and `og:title` `Jan 14:27 (CSP) - Pokoj… - Bible App` → `{ verse: '„Pokoj vám zanechávám…“ Jan 14:27', url: 'https://www.bible.com/bible/509/JHN.14.27' }`.
  - `'a range reads each verse, at most six, and writes the range'`: `ROM.8.38-39` → texts joined by a space, reference `Řím 8:38–39`.
  - `'requests say who they are'`: the real `get` sends `User-Agent: Kompas/1.0 (personal notes app)` (bible.com answers 403 to browser-like agents).
  - `'a non-digit version falls back to 509'`.

  `oauth.test.ts`:
  - `'start redirects to Google with both scopes, access_type=offline, prompt=consent'`, `redirect_uri` = `<origin>/oauth/callback`.
  - `'callback exchanges the code and shows the refresh token once, with the wrangler command'` (page contains `npx wrangler@4 secret put GOOGLE_REFRESH_TOKEN`).
  - `'both answer 404 once GOOGLE_REFRESH_TOKEN is set'` (closed after setup, so nobody else can use them).

- [ ] **Step 2: Run** `npx jest tests/helper` — FAIL (no module).

- [ ] **Step 3: Implement**

  Port `C:\OTHER\claude project obsidian_glass\server\verse.js` without its cache and translation label; keep its regexes, the 6-verse cap and the entity decoding. `/verse` also stays behind the owner check.

- [ ] **Step 4: Write `docs/calendar-helper-setup.md`** for the owner, numbered, each step with what they should see:
  1. Cloudflare account (free) → `npx wrangler@4 login` in `helper/`.
  2. `npx wrangler@4 deploy` → note the URL `https://kompas-helper.<name>.workers.dev`; tell Claude the URL (it goes into `src/config.ts` as `HELPER_URL`).
  3. Google Cloud: new project "Kompas", enable Google Calendar API, OAuth consent screen External, add yourself as test user, then **Publish app → In production** (so the approval lasts beyond 7 days); OAuth client "Web application" with redirect `https://kompas-helper.<name>.workers.dev/oauth/callback`.
  4. `npx wrangler@4 secret put GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (pasted by the owner).
  5. Open `<helper>/oauth/start`, accept Google's "unverified app" warning once, copy the shown command and run it (`GOOGLE_REFRESH_TOKEN`).
  6. In Kompas → Settings → Calendar → **Show my drive id** (Task 6), then `npx wrangler@4 secret put OWNER_DRIVE_ID`.
  7. Settings → Calendar shows "Connected" and the calendar list.
  Plus "If it stops working": the Google access warning means repeat step 5.

- [ ] **Step 5: Run** `npx jest tests/helper` — PASS; tsc clean.

- [ ] **Step 6: Commit** — `feat(helper): verse of the day, one-time Google approval, setup guide`

- [ ] **Step 7: Owner checkpoint (stop and ask).** Ask the owner to follow the guide up to step 5. When they give the helper URL, put it in `src/config.ts` as `export const HELPER_URL = '<url>';` (Task 5 reads it; `''` until then). Later tasks do not wait for this: they work against the fake client and show "not set up" without it.

---

### Task 4: Event model and bank holidays

**Files:**
- Create: `src/calendar/event.ts`, `src/calendar/holidays.ts`
- Test: `tests/calendar/event.test.ts` (first line `process.env.TZ = 'Europe/Prague';`), `tests/calendar/holidays.test.ts`

**Interfaces:**
- Consumes: `GoogleEvent`, `GoogleEventInput` (copy the two types into `event.ts`; the app does not import from `helper/`).
- Produces:
  ```ts
  export interface CalEvent { id: string; calendarId: string; title: string; start: string; end: string; allDay: boolean; location?: string; description?: string; recurringEventId?: string; color?: string }
  export function fromGoogle(g: GoogleEvent, color?: string): CalEvent // all-day end = Google end.date − 1 day
  export function toGoogle(e: Pick<CalEvent, 'title' | 'start' | 'end' | 'allDay' | 'location' | 'description'>): GoogleEventInput // all-day end + 1 day; timed: dateTime 'YYYY-MM-DDTHH:mm:00', timeZone 'Europe/Prague'
  export function eventDays(e: CalEvent): string[] // every day it touches; a timed event ending at 00:00 does not touch that day
  export interface Holiday { date: string; name: string }
  export function easterSunday(year: number): string
  export function holidays(year: number): Holiday[] // CZ and SK merged, one entry per date
  export function holidayOn(day: string): string | null
  ```

- [ ] **Step 1: Write the failing tests**
  - `'a timed event at 09:00 Prague in winter and in summer reads 09:00'`: `2026-10-25T09:00:00+01:00` → start `2026-10-25 09:00`; `2026-03-29T09:00:00+02:00` → `2026-03-29 09:00`.
  - `'a three-day all-day event ends on its third day and goes back to Google unchanged'`: `{ date: '2026-12-24' }`–`{ date: '2026-12-27' }` → end `2026-12-26`; `eventDays` → 3 days; `toGoogle` → end date `2026-12-27`.
  - `'toGoogle sends local times with Europe/Prague'`.
  - `'a timed event 23:00–00:00 touches one day'`; `'22:00–02:00 touches two'`.
  - `'an event without a title is "(No title)"'`.
  - `easterSunday(2026)` = `'2026-04-05'`, `2027` = `'2027-03-28'`, `2030` = `'2030-04-21'`.
  - `holidayOn('2027-03-26')` = `'Velký pátek'`; `'2027-03-29'` = `'Velikonoční pondělí'`; `'2026-07-06'` = `'Jan Hus'`; `'2026-08-29'` = `'Výročie SNP (SK)'`; `'2026-12-25'` = `'1. svátek vánoční'`; `'2026-12-09'` = `null`.

- [ ] **Step 2: Run** `npx jest tests/calendar` — FAIL (no module).

- [ ] **Step 3: Implement**

  Easter: the anonymous Gregorian algorithm. Lists: CZ — 1 Jan Den obnovy samostatného českého státu, Velký pátek, Velikonoční pondělí, 1 May Svátek práce, 8 May Den vítězství, 5 Jul Cyril a Metoděj, 6 Jul Jan Hus, 28 Sep Den české státnosti, 28 Oct Vznik samostatného československého státu, 17 Nov Den boje za svobodu a demokracii, 24 Dec Štědrý den, 25 Dec 1. svátek vánoční, 26 Dec 2. svátek vánoční. SK days not already CZ holidays get the Slovak name and ` (SK)`: 6 Jan Zjavenie Pána, 29 Aug Výročie SNP, 15 Sep Sedembolestná Panna Mária, 1 Nov Sviatok všetkých svätých. **Before coding, check the current Slovak list on an official source** (slov-lex.sk or the Slovak government): Slovakia stopped some days off from 2025 (1 Sep and 17 Nov at least) — follow the source and adjust the test if it differs, recording a ruling.

- [ ] **Step 4: Run** `npx jest tests/calendar` — PASS.

- [ ] **Step 5: Commit** — `feat(calendar): event model and CZ/SK holidays`

---

### Task 5: Helper client, event cache and `EventsProvider`

**Files:**
- Create: `src/calendar/helperClient.ts`, `src/calendar/eventCache.ts`, `src/calendar/EventsProvider.tsx`
- Modify: `src/config.ts` (add `export const HELPER_URL = '';` unless Task 3 step 7 set it), `src/settings/sharedSettings.ts`, `app/_layout.tsx` (wrap in `EventsProvider` inside `NotesProvider`)
- Test: `tests/calendar/helperClient.test.ts`, `tests/calendar/eventsProvider.test.tsx`, `tests/settings/sharedSettings.test.ts` (add cases)

**Interfaces:**
- Consumes: `CalEvent`, `fromGoogle`, `toGoogle` (Task 4); routes (Tasks 2, 3); `getAuth().getAccessToken(force?)`.
- Produces:
  ```ts
  export type HelperErrorKind = 'not-set-up' | 'offline' | 'google-auth' | 'not-owner' | 'gone' | 'failed';
  export class HelperError extends Error { kind: HelperErrorKind }
  export interface HelperClient {
    calendars(): Promise<{ id: string; name: string; color: string; primary: boolean }[]>;
    events(from: string, to: string, calendarIds: string[]): Promise<GoogleEvent[]>;
    create(calendarId: string, e: GoogleEventInput): Promise<GoogleEvent>;
    update(calendarId: string, id: string, scope: 'this' | 'all', e: GoogleEventInput): Promise<void>;
    remove(calendarId: string, id: string, scope: 'this' | 'all'): Promise<void>;
    series(calendarId: string, id: string): Promise<{ title: string; count: number | null }>;
    verse(version: string): Promise<string>;
    whoami(): Promise<string>;
  }
  export function createHelperClient(baseUrl: string, getToken: (force?: boolean) => Promise<string>, fetchFn?: typeof fetch): HelperClient
  // eventCache.ts — a month key is 'YYYY-MM'
  export function readMonth(month: string): { at: number; events: CalEvent[] } | null
  export function writeMonth(month: string, events: CalEvent[], at: number): void
  // EventsProvider.tsx
  export type EventsStatus = 'not-set-up' | 'loading' | 'live' | 'offline' | 'google-auth' | 'failed';
  export function useMonthEvents(months: string[]): { events: CalEvent[]; status: EventsStatus; loadedAt: number | null }
  export function useEventsActions(): { client: HelperClient | null; refresh(months: string[]): Promise<void>; canEdit: boolean }
  export function monthsCovering(from: string, to: string): string[] // inclusive day range → month keys
  ```
  Shared settings gain `calendars: { id: string; show: boolean; area?: 'personal' | 'work' | 'god' }[]` (default `[]`; a calendar not listed is shown) and `newEventCalendar: string` (default `''` = the primary calendar). Event colours: the calendar's Google colour.

- [ ] **Step 1: Write the failing tests**
  - `helperClient`: `'a 401 gets a fresh token once and retries'` (getToken called with `true`, second answer 200 → resolves); `'a second 401 → HelperError not-owner'`; `'502 google-auth → kind google-auth'`; `'fetch throwing → kind offline'`; `'empty baseUrl → kind not-set-up without a request'`; `'404 gone → kind gone'`.
  - `sharedSettings`: `'calendars and newEventCalendar default to [] and "" and read back'`.
  - `eventsProvider` (fake client injected through a `client` prop on the provider, used only by tests):
    - `'shows the cached month at once, then the loaded one'`, status `live`.
    - `'offline: keeps the cache and says offline with its time'`, `loadedAt` = the cache's `at`; `canEdit` false.
    - `'google-auth keeps the cache and says google-auth, not offline'`.
    - `'hidden calendars are not asked for'` (`calendars: [{ id: 'B', show: false }]`).
    - `'two screens asking for the same month make one request'`.
    - `'monthsCovering("2026-11-30", "2026-12-06") is ["2026-11", "2026-12"]'`.

- [ ] **Step 2: Run** `npx jest tests/calendar tests/settings` — FAIL.

- [ ] **Step 3: Implement**

  Cache like `usePersistentFlag`: localStorage key `kompas.events.<YYYY-MM>` on web, a `Map` elsewhere. A month is loaded when first asked for, again on `refresh`, and when the app comes back to the foreground (`useFocusOnActive`-style `AppState` listener) if older than 5 minutes. A month's request is `from = YYYY-MM-01`, `to` = the first of the next month.

- [ ] **Step 4: Run** the three test files — PASS; `npx tsc --noEmit`, `npx expo lint` clean.

- [ ] **Step 5: Commit** — `feat(calendar): helper client, per-device event cache, EventsProvider`

---

### Task 6: Settings → Calendar

**Files:**
- Create: `src/settings/CalendarSettings.tsx`
- Modify: `app/(tabs)/settings.tsx` (a "Calendar" section after sync)
- Test: `tests/settings/calendarSettings.test.tsx`

**Interfaces:**
- Consumes: `useEventsActions`, `HelperError` (Task 5); the settings service's `update({ calendars, newEventCalendar })`.

- [ ] **Step 1: Write the failing tests** (fake client)
  - `'not set up: says "The calendar helper is not set up yet" and links the setup guide'` (link text `How to set it up`, opens `https://github.com/samuell129/kompas/blob/main/docs/calendar-helper-setup.md`).
  - `'connected: lists calendars with a Show switch and Personal/Work/God chips'`; switching Show off saves `calendars: [{ id: 'B', show: false }]`; picking Work saves `area: 'work'`.
  - `'New events go to: picks a calendar'` saves `newEventCalendar`.
  - `'Show my drive id' shows the id from /whoami with a Copy button` (only while the helper answers it).
  - `'google-auth: says "Google access needs renewing" and how'` (points to step 5 of the guide).

- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; tsc, lint.

- [ ] **Step 5: Commit** — `feat(settings): calendar settings`

---

### Task 7: Calendar month view and day panel

**Files:**
- Create: `src/calendar/layout.ts`, `src/calendar/MonthView.tsx`, `src/calendar/DayPanel.tsx`, `src/calendar/DayTimeline.tsx`, `src/calendar/CalendarScreen.tsx`
- Modify: `app/(tabs)/calendar.tsx` (render `CalendarScreen`)
- Test: `tests/calendar/layout.test.ts`, `tests/calendar/month.test.tsx`

**Interfaces:**
- Consumes: `CalEvent`, `eventDays`, `holidayOn` (Task 4); `useMonthEvents` (Task 5); `monthGrid`, `isoWeek`, `addDays`, `dayKey` (`src/days/dates.ts`); `useTasks` and `Task` (stage 2); `useNewTask`.
- Produces:
  ```ts
  export interface DayItem { kind: 'event' | 'task'; id: string; title: string; time: string | null; color?: string; calendarId?: string }
  export function dayItems(day: string, events: CalEvent[], tasks: Task[], f: { area?: string; tasks: boolean; events: boolean; areaOf: (calendarId: string) => string | undefined }): DayItem[] // all-day first, then by time; tasks with eventId or done left out
  export interface Bar { event: CalEvent; col: number; span: number; lane: number }
  export function weekBars(week: string[], events: CalEvent[]): Bar[] // all-day and multi-day events
  export function overlapColumns(events: CalEvent[]): { event: CalEvent; col: number; cols: number }[]
  export function hourRange(events: CalEvent[], day: string): { from: number; to: number } // at least 7–21
  export function DayTimeline(props: { day: string; items: DayItem[]; now: Date; onOpen(item: DayItem): void }): JSX.Element // red "now" line only when day is today
  ```

- [ ] **Step 1: Write the failing tests**

  `layout.test.ts`:
  - `'a task with eventId is not drawn; a done task is not drawn'`.
  - `'filters: Work shows Work calendars and Work tasks only; Tasks off hides tasks'`.
  - `'a 3-day event is one bar of span 3; two overlapping bars take two lanes'`; `'a bar crossing Sunday is cut at the week's end'`.
  - `'three events 9–10, 9:30–11, 10–11 make two columns'` (first and third share column 0).
  - `'hourRange is 7–21, grows to 6–23 for a 06:30 and a 22:15 event'`.

  `month.test.tsx` (fake timers at 2026-12-08 12:00, fake client with three events):
  - header `December 2026`, `3 events`, buttons Previous / Today / Next, segmented Month / Week, `New task`.
  - week numbers in the first column (49 for 30 Nov–6 Dec).
  - `'today is marked'` (`accessibilityState.selected` on `day-2026-12-08`), `'24 Dec shows Štědrý den in red'`.
  - `'a day with a day file has a dot'` (`testID` `day-2026-12-07-file`).
  - `'filters: Personal/Work/God chips, Tasks and Events switches, and a legend of the shown calendars'`; Events off hides events and "N events" counts only what is shown.
  - `'more than three items show "+N more"'`; `'on a narrow window events are dots'` (width 375).
  - `'pressing a day opens its panel: events, timeline with now, untimed tasks, habit ring'`.
  - `'+ on a day opens New task with that day planned'`.
  - `'offline shows "Offline — events from 11:42"'`.

- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** (reuse `HabitRing`, `TaskRow`, `Card`, `Segmented`, `Chip`; layout from obsidian_glass's Calendar as described in spec 8.10). **Step 4: Run** — PASS; tsc, lint.

- [ ] **Step 5: Commit** — `feat(calendar): month view and day panel`

---

### Task 8: Calendar week view

**Files:**
- Create: `src/calendar/WeekView.tsx`
- Modify: `src/calendar/CalendarScreen.tsx`
- Test: `tests/calendar/week.test.tsx`

**Interfaces:**
- Consumes: `weekBars`, `overlapColumns`, `hourRange`, `dayItems`, `DayTimeline` (Task 7).

- [ ] **Step 1: Write the failing tests**
  - `'wide: an hour grid 07:00–21:00 with seven day columns and an all-day row'`; `'two overlapping events sit side by side'` (each `width` half of the column); `'the now line is on today only'`.
  - `'narrow: a strip of seven days and a card per day'`; pressing a day in the strip scrolls to its card.
  - `'week header: "Week 50 · 7–13 Dec 2026", Previous/Next move one week'`.

- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; tsc, lint.

- [ ] **Step 5: Commit** — `feat(calendar): week view`

---

### Task 9: Event screen — view, create, edit, delete

**Files:**
- Create: `src/calendar/EventScreen.tsx`, `src/calendar/ScopeDialog.tsx`, `app/event/new.tsx`, `app/event/[cal]/[id].tsx`
- Modify: `src/calendar/MonthView.tsx`, `WeekView.tsx`, `DayPanel.tsx` (events open `/event/<cal>/<id>`; a "New event" button opens `/event/new?date=<day>`)
- Test: `tests/calendar/eventScreen.test.tsx`

**Interfaces:**
- Consumes: `useEventsActions`, `useMonthEvents`, `toGoogle`, `fromGoogle` (Tasks 4–5); `DateTimeField`, `UndoToast` patterns.
- Produces: `ScopeDialog({ visible, action: 'change' | 'delete', onPick(scope: 'this' | 'all'), onCancel })` — an in-app modal (window.confirm has only two buttons).

- [ ] **Step 1: Write the failing tests** (fake client)
  - fields: Title, Starts (date and time), Ends, All day switch, Calendar picker, Location, Description.
  - `'new event saves to the chosen calendar and refreshes its month'`; default calendar = `newEventCalendar` or the primary one.
  - `'ends before it starts → "Ends before it starts" and nothing is sent'`.
  - `'all day hides the times and sends dates'` (a 1-day all-day event sends end = next day).
  - `'changing a repeating event asks This event / All events and sends that scope'`.
  - `'deleting a repeating event, All events: "Delete all 52 events of Sunday service?"'`; `count: null` → `"Delete every event of Sunday service?"`; a single event → `"Delete Dentist?"`.
  - `'offline: fields read-only, Save and Delete disabled, note "Editing events needs a connection"'`.
  - `'an event deleted in Google meanwhile: "This event is gone" after a save attempt'` (kind `gone`).

- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; tsc, lint.

- [ ] **Step 5: Commit** — `feat(calendar): event screen with repeating-event scope`

---

### Task 10: Events in Today and Home; Make event on a task

**Files:**
- Modify: `src/today/cards.tsx` (`AgendaCard`), `src/home/CalendarCard.tsx`, `src/tasks/TaskScreen.tsx`, `src/tasks/task.ts` (`eventId`, `eventCalendar` read into `Task`), `src/today/cards.tsx` agenda filter
- Test: `tests/ui/agenda.test.tsx` (or the existing Today test file), `tests/ui/home.test.tsx`, `tests/tasks/taskScreen.test.tsx`

**Interfaces:**
- Consumes: `dayItems`, `DayTimeline` (Task 7); `useMonthEvents`, `useEventsActions` (Task 5); `toGoogle` (Task 4).
- Produces: task fields `eventId` (Google event id) and `eventCalendar` (its calendar id). Ruling to record: the spec names only `eventId`; the Event screen route needs the calendar too, so `eventCalendar` is added.

- [ ] **Step 1: Write the failing tests**
  - Agenda: `'"2 events · 1 open task"'`; all-day events listed first; timed events and timed tasks on the timeline; `'a task with eventId is not listed'`; the now line only on today.
  - Home calendar card: `'a day with events has an event mark'` (`testID` `home-day-2026-12-10-events`), holidays in red.
  - Task screen:
    - `'Make event with planned 2026-12-10 09:00 and 90 min creates 09:00–10:30 in newEventCalendar, title and description copied, then shows "Event created" and Open event'`; fields `eventId`, `eventCalendar` saved.
    - `'Make event without a planned day is disabled: "Plan a day first"'`; `'planned without a time makes an all-day event'`.
    - `'after Make event, changing the task does not touch the event'` (no client call on title change).
    - `'offline: Make event disabled with "Editing events needs a connection"'`.

- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; tsc, lint.

- [ ] **Step 5: Commit** — `feat: events in Today and Home; Make event on a task`

---

### Task 11: Verse of the day filled in

**Files:**
- Create: `src/calendar/useVerse.ts`
- Modify: `src/today/cards.tsx` (`VerseCard` calls it for today), `src/home/HomeCards.tsx` (placeholder `Verse of the day arrives in stage 3.` → `No verse yet today`)
- Test: `tests/calendar/verse.test.tsx`

**Interfaces:**
- Consumes: `useEventsActions().client.verse(version)` (Task 5); `useDayWriter(key)` / day service `update(key, fn)`; shared setting `verseTranslation`.
- Produces: `useVerseOfTheDay(dateKey: string, isToday: boolean): void`.

- [ ] **Step 1: Write the failing tests**
  - `'today with no verse fetches it once and saves it to the day file'` (field `verse`).
  - `'a verse already there (typed or saved) is never replaced'`, also when it arrives while the request is running (the write checks the field inside `update`).
  - `'another day does not fetch'`; `'not set up or offline: nothing happens, no error shown'`.
  - `'saving the verse does not start the day'` (Home's ring stays "–" for that day: `dayStarted` false).

- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; tsc, lint.

- [ ] **Step 5: Commit** — `feat: verse of the day filled in automatically`

---

### Task 12: Stage 3 check

**Files:**
- Create: `docs/superpowers/2026-12-08-stage-3-check.md`

- [ ] **Step 1:** `npx jest --maxWorkers=2` (in the background), `npx tsc --noEmit`, `npx expo lint` — all clean; record the counts.
- [ ] **Step 2:** Look at the Calendar, Event, Today and Settings screens in the local web app **without clicking anything that writes** (the owner's data syncs to OneDrive; events are the owner's real Google events).
- [ ] **Step 3:** Write the check doc in the Stage 2 doc's shape: what was seen, what tests cover, and the owner's device checks:
  1. Settings → Calendar: "Connected", the calendar list; hide one calendar → it disappears from Month on both devices after sync.
  2. Create a test event on the iPhone → it appears in Google within seconds and on the PC after a refresh; change it in Google → Kompas shows the change.
  3. A repeating test series of 3: change "This event" (only one moves), then delete "All events" (the dialog names 3).
  4. Make event from a task with a planned time → the event in Google at that time; the task is not shown twice in Today.
  5. Airplane mode: Calendar shows the last events with "Offline — events from …"; edit buttons are disabled.
  6. Today's verse appears by itself; typing over it keeps your text.
  7. **Risk 3:** 8 days after setup, events still load (Google approval lasted).
  8. **Risk 4:** the verse still arrives (bible.com still answers the helper).
- [ ] **Step 4: Commit** — `docs: stage 3 check`
