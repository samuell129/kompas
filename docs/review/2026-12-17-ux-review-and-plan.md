# Kompas: user review and improvement plan (17 Dec 2026)

Walked through on the local copy (not signed in, so no OneDrive data), at PC size (1280×800) and phone size (375×812), dark and light.
About 20 screens plus the capture → Inbox → delete flow.

Not covered: the signed-in app with real data, a real iPhone, the Electron PC app, Obsidian.

Certainty tags: **[Certain]** = seen or measured; **[Probable]** = strong inference; **[Guess]**.

---

## Part 1: as a user, what bothers me

### A. I don't know where things live (the biggest problem)

1. **The same links, four times.** [Certain]
   - Home has Ongoing, Areas and Collections cards.
   - The sidebar has Ongoing, Areas and Collections pages that show those same cards and nothing else. The Ongoing page is 3 rows; the Areas page is 2 rows.
   - The Personal and Work pages link to Tasks, Projects, Goals and Calendar a fourth time.
   - Four routes to the same place, and no rule that tells me which one is "the" place.
2. **"Areas" mean two things.** [Certain]
   - They are pages (Personal, Work) and also filters (Calendar and Tasks: All areas / All but Work / Personal / Family / Work).
   - The Calendar filter shows **Family**, but the Areas page lists only Personal and Work.
   - The two Area rows describe themselves differently: "0 notes · 0 projects" vs "0 projects · 0 tasks".
3. **The phone tab bar promotes the wrong things.** [Certain]
   - Tabs: Home, Ongoing, Areas, Collections, Calendar. Ongoing and Areas are 2–3 links each.
   - Inbox and Notes, which I use every day, are unlabeled 16 px icons in Home's header.
   - The tab bar vanishes on Tasks and Health but stays on Notes.
4. **No search.** [Certain] I can't find a note, task, recipe or book from anywhere. Ctrl+K opens "capture", and inside a note Ctrl+K inserts a web link, so the shortcut every other app uses for search does something else twice.
5. **The back button after a reload says "‹ Home".** [Certain]
   - Clicking through works: Collections → Food shows "‹ Collections".
   - But a page opened fresh (reload, bookmark, "Open in new window") always says "‹ Home", even for Food, whose parent is Collections.

### B. Page headers are different on every page

6. **The ⋮ menu covers the page's own buttons.** [Certain, measured]
   - "Page options" sits at x 1228–1264, y 12–48; "New book" spans x 1137–1249, y 30–68, so they overlap by about 21×18 px.
   - Clicking the right end of "New book" opens the menu instead.
   - The same happens on Food (New recipe), Money (New note), Work (Home), God (Open Bible) and Tasks (New task).
7. **The main action looks different everywhere.** [Certain]
   - Tasks: a blue filled "New task".
   - Projects: plain blue text in the corner.
   - Goals: a button below the header.
   - Food and Books: grey pills.
   - **Calendar's main button is "New task"**; adding an event is a small "+ Event" in the side card.
8. **Header pills are a different set on every page, and "Home" is redundant.** [Certain]
   - Health: Today / Habits / Home.
   - Personal and Work: Today / Home.
   - God: Open Bible.
   - "Home" is already in the sidebar and tab bar. On the phone's Health page there are two Home buttons stacked: "‹ Home" and the "Home" pill.

### C. Screens full of zeros

9. **Stats before content.** [Certain]
   - Personal shows 4 stat tiles, 4 period tiles and 6 link tiles before anything I wrote.
   - Tasks shows 4 count tiles above an empty board. On the phone the first task row starts below the middle of the screen.
   - Health has three "–" tiles each for weight, sleep and steps.
10. **Repeated information.** [Certain]
    - Home shows a big 19:33 clock next to the system clock.
    - Work shows "Next 7 days: 0 meetings" right beside "Sign in to OneDrive to see events".
    - Signed out, "Sign in to OneDrive…" appears in about 5 cards instead of once.
11. **Empty states don't help.** [Certain]
    - "No projects here yet" and "No goals here yet" have no button next to them.
    - Books says "Set a book's status to "Čte"", which uses the internal value instead of explaining.

### D. Mixed language

12. **Czech values show up inside the English UI.** [Certain]
    - Books: "Čte", "chci číst".
    - Food difficulty: Snadné / Střední / Náročné.
    - Calendar holidays: "Štědrý den", "1. svátek vánoční".
    - Keeping Czech values in the files was the right call; the screen should show a label for them.

### E. Capture

13. **Capture promises more than it does.** [Certain]
    - The placeholder says "thought, task or event". I typed "Call dentist tomorrow 10:00" and got a plain Inbox item: no date, no event.
    - The Inbox offers Make task / Move to / Make note / Archive / Delete, but **no "Make event"**.
    - After Save there's no message; the only sign is a red "1" on a tiny header icon. The sidebar's Inbox item has no count.
    - Home says "Capture a thought, task or event…" and the Inbox says "Capture an idea…": the same box with two names.

### F. Layout

14. **Collections**: 9 small icons in one row inside a card, with about 80 % of the screen empty. [Certain]
15. **Phone headers.** [Certain]
    - Health: the icon gets its own row and "Health & Fitness" wraps onto two lines.
    - Calendar: 3 rows of filter chips plus "New task" come before the month grid.
    - Tasks: the filters wrap onto 3 rows.
16. **Small text.** [Probable] Subtitles, chips and card captions look about 11 px on PC, which is below Apple's 13 pt desktop default. Not measured yet.

### What already works (keep it)

- Delete → "Deleted · Undo" toast.
- The consistent glass look in dark and light.
- The keyboard shortcut sheet (?).
- Right-click formatting in notes.
- Holidays in the calendar.
- The habit ring.
- The back button when you click your way in.

---

## Part 2: as a senior developer, the plan

Principle: **fix the structure first, then the page kit, then features.** New features on top of a confusing map make it more confusing.

### Phase 0: quick fixes (about 1 day, no design questions)

| Fix | Where |
|---|---|
| ⋮ gets its own slot in the header row instead of floating over it | `src/ui/PageMenu.tsx` plus the header layout |
| Show labels for Czech values (Čte → Reading, Snadné → Easy…); files keep Czech | collections config, a label map |
| Calendar's main button: "New event"; New task goes into a menu | `app/(tabs)/calendar.tsx` |
| Every "No … yet" gets its action button | Projects, Goals, Books, Food… |
| Capture: a toast "Added to Inbox · Open · Undo"; Inbox count in the sidebar; one placeholder | capture box, sidebar |
| After a reload, the back button goes to the real parent (Food → Collections), not Home | `backTitle` fallback per route |
| Remove the duplicate "Home" pills and Home's clock | HabitsScreen, TodayScreen, ReviewScreen, Home |

### Phase 1: one map of the app (the biggest win; needs your decision first)

Proposal (draft it as a mockup first):

- **Areas become a filter, not pages.** One switch everywhere: All / Personal / Work / Family. Personal and Work then become Home with that filter on, so the separate dashboards go away.
- **Sidebar:** Home · Inbox (count) · Calendar · Tasks (Projects and Goals as tabs inside) · Notes · Collections · Settings. Ongoing and Areas pages go away; their links already live on Home.
- **Phone tabs:** Home · Inbox · Calendar · Tasks · More (Notes, Collections, Settings). The tab bar stays visible on every screen.
- Family either exists everywhere or nowhere.

### Phase 2: one page kit (so all 40 screens look alike)

- `PageHeader`: title, icon, subtitle, **one** primary action, secondary actions, ⋮. The same on all screens, so the overlap can't come back.
- `EmptyState`: text plus action.
- `StatRow`: hidden or folded to one line while everything is 0.
- Move the screens over one by one, plus a test that every route uses `PageHeader`.

### Phase 3: search

- **Ctrl+K = search** across notes, tasks, projects, collection items and events, built from the local store (no server). Capture stays on "/" and "N". In the note editor, Ctrl+K keeps inserting a link.
- Phone: search at the top of Home, or pull down.

### Phase 4: smart capture

- Read dates and times ("tomorrow 10:00", "zítra", "pá 14:00"), `#area` and `!priority`.
- While typing, show what it will become: "→ Event · Fri 18 Dec 10:00".
- The Inbox gets "Make event".

### Phase 5: dashboards that earn their space

- Home cards can be chosen and reordered; cards with no data shrink to one line.
- Health, Money and Books show stats only once there is data.

### Phase 6: quality pass

- **Accessibility:** a text-size floor (13 px PC / 11 px minimum), measured contrast, labels on icon-only buttons.
- **break-ui pass:** long names, 500 notes, emoji, empty fields.
- **A real-phone pass** on the iPhone (the format row and colours are still untested there).
- **End-to-end tests for the 4 main flows:** capture → triage → task; note create → link → tag; sign-in survives a restart; delete → undo.
- **Big files** (NoteEditor 666 lines, SessionScreen 623, MoneyPageScreen 607): split only when touched for a feature, not as a project of its own.

### Order and why

0 → 1 → 2 → 3 → 4 → 5 → 6.

- Phase 1 changes where everything lives, so Phases 2–5 would otherwise be built twice.
- Phase 0 is safe to do now because it doesn't depend on Phase 1.
