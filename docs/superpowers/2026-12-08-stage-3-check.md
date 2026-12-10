# Stage 3 check: Calendar, events, Make event, verse of the day

Plan: `docs/superpowers/plans/2026-12-08-stage-3-calendar.md`. Branch `stage-3`, not merged or deployed yet.
The calendar helper (Cloudflare Worker in `helper/`) is **not set up**: the owner does that from
`docs/calendar-helper-setup.md`, then `HELPER_URL` in `src/config.ts` gets the helper's address. Until
then the app shows "Calendar not connected — see Settings" and everything else works as before.

## Verified on the PC (local web app, 10 December 2026)

The local web app holds the owner's real data and syncs it to OneDrive, so screens were **looked at,
not clicked** (nothing created, ticked or saved). With no helper set up, no Google events could be seen;
everything about events is covered by automated tests with a fake helper instead
(`npx jest --maxWorkers=2`: 650/650 before the fix below, plus its test; `npx tsc --noEmit` and
`npx expo lint` clean).

| Screen | Seen in the browser | Covered by tests |
|---|---|---|
| Calendar | "December 2026", "0 events", Previous/Today/Next, Month/Week, New task, "Calendar not connected — see Settings", area chips, Tasks/Events chips, week numbers 49–53, holidays in red (24–26 Dec, 1 Jan), today circled, the day panel with an empty timeline and the red now line | count of shown events; "+N more"; multi-day bars once; phone dots; day panel (events, timeline, untimed tasks, habit ring, now line only today); "+" opens New task on that day; area/Tasks/Events filters; legend; "Offline — events from HH:mm" with cached events; no helper still shows tasks |
| Week | — | header "Week 50 · 7–13 Dec 2026" (and across months and years); hour grid 07:00–21:00, seven columns, all-day row; overlapping items side by side; now line on today; phone strip and day cards, strip scrolls to the card |
| Event | — | fields; new event to `newEventCalendar` (else primary) and the month reloaded; "Ends before it starts"; all day sends dates (end = next day); repeating: This event / All events with that scope; delete "Delete all 52 events of …", "Delete every event of …", "Delete Dentist?"; offline read-only with "Editing events needs a connection"; "This event is gone" |
| Today | — | agenda "2 events · 1 open task", all-day first, timeline of timed events and tasks, a task made into an event not listed, now line on today only; the verse fetched once, saved to the day, never over a typed verse, not on other days, quiet when offline, does not start the day |
| Home | "No verse yet today"; day labels with holiday names ("Thursday 24 December, Štědrý den") | event mark on days with events; holidays red |
| Task | — | Make event: planned time + duration (one hour without one, past midnight ends next day), all day without a time, title and description copied, `eventId` + `eventCalendar` saved, "Event created" / Open event, "Plan a day first", offline disabled, later task changes don't touch the event |
| Settings | "The calendar helper is not set up yet." | Calendar section: Connected, show/hide calendars, areas, new-events calendar, the Kompas id and Copy, shown while the helper is not set up ("The helper is not set up yet. Your Kompas id (for OWNER_DRIVE_ID):") |

Found and fixed on the way (each with a test that failed first):
- On the web every month day was a `<button>` holding the "+" `<button>`, which is invalid HTML (React
  logged a hydration error). The day cell is no longer a button; "+" still is.
- The verse was fetched before the file index's first load, so with the default translation and
  without seeing a verse already on file.
- A test fixed, not code: the "+N more" count and the offline test's wait (see the ledger rulings).

Seen but left (minor): a day with nothing timed still draws the whole 07–21 grid in the day panel; the
Tasks and Events chips read only their text to a screen reader (no "show/hide" in the name).

## The owner's check on the real devices (after the helper setup and a deploy, only with the owner's go-ahead)

Reload the installed web app twice after a deploy (the service worker keeps the old version once).
Use test events and tasks for these, and delete them afterwards.

1. **Settings → Calendar** shows "Connected" and the calendar list. Hide one calendar → its events leave
   Month on both devices after a sync.
2. **Create a test event on the iPhone** → it appears in Google within seconds and on the PC after a
   refresh; change it in Google → Kompas shows the change.
3. **A repeating test series of 3**: change "This event" (only one moves), then delete "All events"
   (the dialog names 3).
4. **Make event** from a task with a planned time → the event is in Google at that time; the task is not
   shown twice in Today.
5. **Airplane mode**: Calendar shows the last events with "Offline — events from …"; the edit buttons are
   disabled.
6. **Today's verse** appears by itself; typing over it keeps your text.
7. **Risk 3:** 8 days after setup, events still load (the Google approval lasted).
8. **Risk 4:** the verse still arrives (bible.com still answers the helper).

## iCal calendars (spec 2026-12-10)

Needs the helper redeployed with the `/ical` route (`helper/src/ical.ts`) first.

9. **Settings → Calendar → iCal calendars**: paste a public address, e.g. Google's Czech holidays
   `webcal://calendar.google.com/calendar/ical/cs.czech%23holiday%40group.v.calendar.google.com/public/basic.ics`
   → it is added under its own name, and the address is not shown.
10. Its events appear on Month, Today and Home, on the iPhone and the PC, in the calendar's colour; opening one
    says "From an iCal calendar — read only".
11. Switch it off → its events leave; give it an area → the area filter follows it; Remove → it asks, then it is gone.
12. Paste a web page address (not a calendar) → "That address is not an iCal calendar", nothing added.

## A friend's check (second account, spec 2026-12-10 "Kompas for friends")

Use a second Microsoft account (a friend, or a test account) on the web app, with the helper deployed.

13. **Not on the list:** Settings → Calendar says "You are not on this Kompas yet" with the id and Copy;
    Calendar shows no events.
14. **Added:** the owner adds that id and a name in People → the friend sees **Connect Google Calendar**.
15. **Connect:** approve in the browser (Google warns it is unverified: Advanced → Go to Kompas) → press
    **Done** → "Connected" and the friend's own calendars appear (can take a minute).
16. **Own events only:** the friend sees their own events, never the owner's, and the owner never sees
    the friend's.
17. **Removed:** the owner presses Remove → the friend's next request says "You are not on this Kompas
    yet" and the app's access is gone at myaccount.google.com/permissions.
18. **Disconnect:** a connected person presses **Disconnect Google Calendar** → back to **Connect Google
    Calendar**, events no longer load.
