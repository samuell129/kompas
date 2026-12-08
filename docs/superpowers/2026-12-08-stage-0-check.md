# Stage 0 check — 2026-12-08

Branch `stage-0`, checked on the local web app (`npx expo start --web`, port 8081) in the in-app browser.
Automated: 321 Jest tests pass (`npx jest --maxWorkers=2`); `npx tsc --noEmit` and `npx expo lint` are clean.

## Verified in the browser

**PC, 1440×900**
- Opens on Home: kicker "Tuesday 8 December · Week 50", title "Good morning." (no name set).
- The capture box has focus on load (the active element is the box).
- Typing an idea and pressing Enter clears the box; the idea shows in the Inbox ("just now").
- The sidebar shows eight items in order: Home, Inbox, Calendar, Ongoing, Areas, Collections, Notes, Settings.
- Settings → "Your name" = Sam, then leave the field: after a reload Home says "Good morning, Sam."

**Phone size, 390×844**
- The bottom bar shows exactly Home, Ongoing, Areas, Collections, Calendar.
- Home shows the round buttons Inbox (with the count, "Inbox 1"), Notes, Settings; Inbox opens the Inbox.
- Areas says "Coming in stage 4."; the other placeholders are covered by their route files (Ongoing 2, Collections 7, Calendar 3).

Not checked here: real devices and OneDrive sync (needs a deploy and the owner's sign-in).

## Owner's checklist on the real devices (after a deploy, only with the owner's go-ahead)

1. PC: Settings → set "Your name"; wait for sync (Settings shows "Up to date").
2. iPhone (Home Screen app): pull to sync; Home greets with the same name.
3. iPhone: capture a thought on Home; PC: it appears in the Inbox after sync.
4. iPhone: the bottom bar shows Home, Ongoing, Areas, Collections, Calendar; Inbox, Notes and Settings open from Home's round buttons.

## Spec risk 1 (day files edited on two devices)

The field-by-field merge of `days/YYYY-MM-DD.md` and `.kompas/settings.md` is covered by the Task 2 and Task 3
tests (merge with a base, fixed-path files created on two devices). Its real-device check moves to stage 1,
when habits can be ticked on both devices on the same day.

## Noted for stage 1

- On the phone, Inbox, Notes and Settings are hidden tabs: none of the five bar items is highlighted there,
  and the way back is the Home tab. Stage 1's restyle should give them a back affordance.
