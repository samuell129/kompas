# iCal calendars in Settings: design

Date: 2026-12-10. Builds on Stage 3 (Calendar, branch `stage-3`, spec `2026-12-08-kompas-life-screens-design.md` section 6).

## Intent

The owner wants to add calendars to Kompas by pasting their **public or secret address in iCal format** in Settings, as many
as they like (for example a shared family calendar, a sports fixture list, a holiday calendar, or another Google account's
secret address). Their events show in Kompas next to the Google events the helper already loads: in the Calendar tab, Today's
agenda and the Home calendar card.

## Goals

- Settings → Calendar gets an "iCal calendars" list: add an address, see its name, remove it, show/hide it, give it an area.
- Any number of addresses.
- Their events appear everywhere Google events appear (Month, Week, day panel, Today agenda, Home card), in the calendar's
  colour, filtered by area and by show/hide the same way.
- Works on the web build (GitHub Pages) and on the phone.
- Offline: the last loaded events still show, as Google events do.

## Non-goals

- Creating, changing or deleting events in these calendars. They are read-only.
- Choosing a colour by hand (a colour is assigned automatically, see below).
- Subscribing to calendars that need a login (CalDAV, basic auth). Only plain `https://` / `webcal://` addresses.
- Faster refresh than the provider offers (Google updates its iCal feeds slowly, sometimes hours behind).

## Anti-goals (a failure even if it works)

- **An address in the source code or the public repo.** The repo `samuell129/kompas` is public; addresses (secret ones act as
  passwords) are user data and live only in OneDrive and on the devices.
- **An address in logs.** The helper must not log the address or echo it in an error message.
- **An open proxy.** The helper's new route must stay owner-only like every other route.
- **One broken address breaking the calendar.** A feed that fails must not stop Google events or the other feeds from showing.

## Constraints

- [Certain] Google's iCal addresses send no `Access-Control-Allow-Origin` header (checked 2026-12-10 with the Czech holidays
  feed), so the web app cannot fetch them; a server must.
- The calendar helper (Cloudflare Worker in `helper/`) is that server. Every route after the owner check (Microsoft token →
  OneDrive driveId = `OWNER_DRIVE_ID`).
- [Probable] Cloudflare's free plan allows about 10 ms of CPU per request. Parsing a large `.ics` file (years of events)
  could exceed it, so **the helper only passes the file through; the app parses it.**
- Event times use Kompas's format (`YYYY-MM-DD` all day, `YYYY-MM-DD HH:mm`) read in Europe/Prague, like `fromGoogle`
  (`src/calendar/event.ts`). An all-day event's `end` is its last day.
- Settings are frontmatter fields in `.kompas/settings.md` (`src/settings/sharedSettings.ts`); each setting is one field so two
  devices merge. A missing or wrongly typed field reads as its default.
- Expo SDK 58; dependencies via `npx expo install`. TDD; `npx tsc --noEmit` and `npx expo lint` clean.

## Approaches

1. **Through the calendar helper (chosen by the owner, 2026-12-10).** A new owner-only helper route fetches an address and
   returns the file; the app parses it, expands repeating events and merges them with Google's. Costs: needs the helper set up
   (needed for Google anyway).
2. **The app fetches addresses directly.** No server, but fails on the web for Google addresses (no CORS). Rejected: the owner
   uses Kompas in the browser.
3. **A public CORS proxy.** Works without the helper, but secret addresses would pass through a stranger's server. Rejected.

## Design

### Settings (`sharedSettings.ts`)

New shared setting `icalCalendars: IcalCalendar[]` (default `[]`):

```ts
interface IcalCalendar {
  id: string;      // short random id made when added; events use calendarId `ical:<id>`
  url: string;     // as pasted, webcal:// turned into https://
  name: string;    // the feed's X-WR-CALNAME when added, else the address's host
  color: string;   // assigned from a fixed palette, the first not already used
  show: boolean;
  area?: 'personal' | 'work' | 'god';
}
```

### Settings screen (`CalendarSettings.tsx`)

A section "iCal calendars" in the Calendar card, below the Google calendars, shown whenever the helper is configured
(`client` exists), even if Google itself is not connected yet:

```
iCal calendars
● Family                     [show ●]   [Personal] [Work] [God]   Remove
● Liga fixtures              [show ●]   [Personal] [Work] [God]   Remove
  Couldn't read this calendar just now.          (per-calendar error, if its last load failed)
[ Paste an iCal address (https:// or webcal://) ]  [Add]
```

- **Add:** the app asks the helper for the address once. If it is not an iCal calendar (no `BEGIN:VCALENDAR`), or cannot be
  fetched, nothing is saved and a message says why ("That address is not an iCal calendar" / "Couldn't reach that address").
  The same address twice is refused ("Already added").
- **Remove** asks first ("Remove <name>?").
- The address is not shown again after adding (it may be secret). Only the name.

### Helper route (`helper/src/ical.ts`)

`POST /ical` with the body `{"url": "<address>"}`, behind the owner check. POST, not a `?url=` query, so the address never
appears in a request URL (Cloudflare's own request logs and analytics record URLs):
- Only `https:` addresses (the app turns `webcal:` into `https:`); anything else → 400 `{error:'bad-url'}`.
- Follows redirects (Google's feeds redirect), but only to `https:` addresses. No blocking of private hosts: the route is
  owner-only and a Worker cannot reach a home network.
- Fetches with a timeout (10 s) and a size cap (5 MB); streams the file through unchanged as `text/calendar` (200), so the
  Worker spends almost no CPU on it (final review, 2026-12-10). 502 `{error:'ical', reason:'not-calendar'}` when the text
  does not start with `BEGIN:VCALENDAR` (after whitespace), `reason:'too-large'` when its Content-Length is over 5 MB (and the
  stream is cut past 5 MB without one), `reason:'unreachable'` for any other failure. The app says "That calendar is too
  large (over 5 MB)" for too-large.
- Never logs the address; error bodies never contain it.

### App: loading and parsing

- New `src/calendar/ical.ts`: `icalEvents(text, calendarId, color, from, to): CalEvent[]` parses the file, expands repeating
  events (RRULE, EXDATE, changed single occurrences via RECURRENCE-ID) inside `[from, to)`, and converts times to Kompas's
  Prague format. Uses the library **ical.js** (Mozilla, pure JS, handles time zones and recurrences). Events are read-only:
  `CalEvent` gains `readOnly?: true`.
- Event ids: the feed's UID, plus the occurrence's start for repeats, so each occurrence is unique.
- `EventsProvider` loads iCal calendars **independently** of Google: a Google failure (`google-auth`, `not-owner`…) leaves iCal
  events showing, and one failing feed leaves the others. Each feed is fetched at most once per refresh (not once per month)
  and expanded for each month asked. Feed events are merged into the month's events and cached with them, so offline shows them.
- A feed's fetched text is kept **in memory only**, reused for 5 minutes (the same staleness as Google months), then fetched
  again on the next month request or refresh. Only the expanded month events are cached on the device, so offline after a
  cold start shows the months viewed before, not new ones.
- Hidden calendars (`show: false`) are neither fetched nor shown; area filters treat `ical:<id>` like a Google calendar id.
  Hidden or removed calendars are filtered out when months are read, the same as hidden Google calendars; their cached
  events drop out at the next load of that month.
- A per-feed status (`ok` / `failed`, the result of its last fetch) lives in the provider beside the Google `status`, and
  feeds the Settings error line.
- Times: a time with a zone (TZID or `Z`) is converted to Prague. A **floating time** (no zone) is read as Prague time. An
  all-day event's last day is the DTEND date minus one day (date arithmetic, no clock involved).
- No de-duplication: a calendar added both as Google and as iCal shows its events twice; the owner hides one.

### Read-only in the UI

- The Event screen for an `ical:` event shows its details with the note "From an iCal calendar — read only" and no edit, delete
  or scope buttons.
- iCal calendars never appear in "New events go to".
- The calendar legend lists them with their colour and name.

## Decided by the owner

- Option 1 (through the helper), 2026-12-10.
- Entered in Settings, multiple calendars, public/secret iCal addresses.

## My calls (correct me)

- Parsing in the app, not the helper (Cloudflare CPU limit).
- ical.js as the parser, rather than hand-written parsing (time zones and repeats are where hand-written parsers break).
- Colours assigned automatically; no colour picker.
- The address is hidden after adding.
- Refresh with the same 5-minute staleness as Google months; the provider decides how stale the feed itself is.
- `POST /ical` with the address in the body, so it never sits in a logged URL.
- Feed text in memory only; months cached as Google's are.
- Floating times read as Prague; no de-duplication with Google calendars.
- `icalCalendars` is one settings field, like `calendars`: two devices adding a calendar in the same moment keep only one
  addition (last write wins). Accepted for a one-person app.
- Redirects followed only to https; private hosts not blocked.

## Left to the builder

- The palette's colours (must differ from the Google calendar colours enough to tell apart, both themes).
- The id format and how webcal→https is normalised.
- How many months of a feed are kept in the device cache.
- Exact layout and copy of the Settings rows, within the sketch above.
