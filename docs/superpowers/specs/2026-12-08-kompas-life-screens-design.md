# Kompas: the life screens (design)

Date: 2026-12-08 · Status: draft for approval (owner answers recorded 2026-12-08) · Builds on `2026-12-06-personal-notes-app-design.md` (sign-in,
local storage and sync, all unchanged unless this document says so) and the glass UI
(`docs/superpowers/plans/2026-12-07-kompas-glass-ui.md`, done).

## 1. Intent

Kompas becomes the owner's one app for daily life, separate from Obsidian. It has the screens of the owner's
earlier app **obsidian_glass** (`C:\OTHER\claude project obsidian_glass`), which ran on the Obsidian vault:
Home, Today, Habits, Tasks, To-do, Calendar, Inbox, Projects, Personal, Work, Health and fitness, Routines, and
the God section, plus Goals and the weekly to yearly reviews that Personal and Home link to (owner, 2026-12-08),
and Collections: Food, Travel, Entertainment, Health & Fitness, Books, Money, Tools, Interesting (owner, after the
second Home draft, 2026-12-08).

The owner will record **the same things in Kompas that they recorded in the vault**, starting empty: nothing is
imported. So every field those screens record needs a place in Kompas; the storage format is Kompas's own and
simpler. Obsidian will never open this data.

The same data on the PC and the iPhone, synced through the owner's OneDrive, as today.

## 2. Goals, non-goals, anti-goals

**Goals**
- The screens above, in the glass look, on the PC (installed web app) and the iPhone (Home Screen web app).
- Every field obsidian_glass records for those screens is recordable in Kompas (section 8 lists them).
  "To-do" is not a separate screen: in obsidian_glass it had already become Tasks' Quick tasks and To buy lists
  plus the Calendar, and Kompas follows that.
- Google Calendar events shown and edited in Kompas; changes visible in Google.
- Everything except calendar editing works offline and syncs when back online.

**Non-goals**
- Importing the vault, or staying readable by Obsidian.
- obsidian_glass screens the owner did not pick: Personal Growth as a collection, Graph, Search as its own tab.
- **Money's Business card and screen** (iDoklad invoices, offers, orders): iDoklad and offers are out, as Work's
  back office is.
- **Work's back office** (customers, price offers, orders, exports, the company-register lookup). The owner:
  "offers will not be part anymore." Work is projects, tasks and events only.
- Windows-only features of obsidian_glass: e-mail conversion, "Open folder in Explorer".
- A native iPhone app (needs the paid Apple membership).

**Anti-goals (failure even if it works)**
- Losing or silently overwriting anything the owner wrote, including when both devices edit the same day.
- Capture that takes more than about two taps from opening the app (today's Inbox rule stays).
- A screen that shows something different on the PC and the iPhone after both have synced.
- Anyone other than the owner reading their calendar or data through the calendar helper.

## 3. Constraints

- **iPhone: Home Screen web app** (Safari → Add to Home Screen), decided by the owner. OneDrive sign-in, sync
  and staying signed in were tested in it on the owner's iPhone on 2026-12-07 and work.
- **PC:** the same web build, installed from Edge or Chrome. Hosted on GitHub Pages, as today.
- One web build serves both devices. Expo Go keeps working as a backup in this sense (builder's call): it still
  builds and runs, and Inbox, Notes and sync work there; the new screens are built web-first, and web-only parts
  (keeping the screen on, hold-to-drag, file upload, the calendar helper) may be missing or plain in Expo Go.
- Expo SDK 58, Expo Router, React Native Web, TypeScript; the existing storage interface and sync engine.
- Data in the OneDrive app folder (`OneDrive/Apps/Kompas/`), Markdown files with YAML frontmatter.
- No server of Kompas's own, except the small calendar helper (section 6).
- The owner is learning React: readable code over clever code.

## 4. Approaches

| Approach | Trade-off | Decision |
|---|---|---|
| **A. Grow the current Kompas app**: new screens as React components, obsidian_glass as the visual model | Keeps sign-in, offline storage, sync with conflicts, the glass components and 250 tests, all tested on the iPhone. obsidian_glass's CSS has to be rewritten as React Native styles. | **Chosen by the owner** |
| B. A plain web app built from obsidian_glass's HTML and CSS | The look copies more directly, but the app shell is thrown away and sign-in, offline use and conflicts are rebuilt and retested. | Rejected |
| A native iPhone app (EAS Build) | Native controls, but $99 a year | Rejected |

obsidian_glass's screen code is not reused either way: it reads the vault's folders and properties, and Kompas
gets its own data. What carries over is the design: layouts, cards, order, wording and colours.

## 5. Data

### 5.1 Files
One item per file, as today, so two devices never edit a shared index. Layout in the app folder:

```
Apps/Kompas/
  inbox/        captured ideas (unchanged)
  notes/        notes (unchanged); also notes inside areas, projects and collections
                (field `area` / `project` / `collection`)
  days/         one file per day: 2026-12-08.md (habits, journal, vitamins, verse, workout done…)
  tasks/        one file per task
  projects/     one file per project
  goals/        one file per goal
  reviews/      one file per period: 2026-W50.md, 2026-12.md, 2026-Q4.md, 2026.md
  routines/     one file per workout routine
  workouts/     one file per workout session
  god/          Bible verses, reflections, church, songs, setlists (field `type` tells them apart)
  collections/  books/, food/, entertainment/, travel/ (one sub-folder per region), tools/, interesting/:
                one file per item (book, recipe or tip, film/series/album, place, tool, note)
  money/        data files (stock trades, crypto trades, children's savings, budget, planned expenses,
                category rules), transactions/YYYY-MM.md (one per month), and money notes
  .kompas/      settings shared by both devices (habits list, journal questions, vitamins…)
```

Shared settings are stored as Markdown files with frontmatter too (e.g. `.kompas/settings.md`), not JSON,
because the sync engine only syncs `.md` files; they then get the same field-by-field merge as everything else
(builder's call).

Each file keeps the existing frontmatter (`id`, `type`, `created`, `updated`, `tags`) plus the fields of its
type (section 8). Free text goes in the Markdown body. Unknown fields are kept when saving (existing rule).

**Day files** are named by date, not by a random name, so both devices write the *same* file for a day. The
first device to create it wins; the other device's new file for the same date is merged into it (5.3), never
saved as `-2`.

### 5.2 Reading it fast
Screens ask questions across many files ("open tasks due this week", "habit ticks this month"). On start-up,
each device parses the frontmatter of every local file into an in-memory index, kept up to date as files change
locally or arrive by sync. For a personal data set (thousands of files) this is fast enough; the builder may
cache the index if start-up gets slow.

### 5.3 Two devices editing the same file: merge, don't conflict
Today any file edited on both devices before syncing becomes a conflict copy. That is right for note text, but
day files change all day on both devices (a habit ticked on the iPhone, another on the PC), so every such day
would become a conflict.

New rule, using the `baseContent` the sync engine already stores (the last synced version):
- **Frontmatter: merged field by field.** A field changed on only one side takes that side's value. A field
  changed on both sides to the same value is fine. A field changed on both sides to different values is a real
  conflict.
- **Body: merged if only one side changed it.** Both sides changed the body: a real conflict.
- **A real conflict** keeps today's behaviour: a conflict copy, shown on the Conflicts screen. Nothing is lost.
- List fields (e.g. a task's checklist) count as one field in v1. (Builder may merge lists item by item later.)

The merge is a pure function with unit tests (same style as the existing pull/push decisions).

## 6. Calendar helper (Google Calendar)

The owner's choice: Kompas shows and edits Google Calendar events, the same on both devices.

- **A small helper of the owner's own**: a Cloudflare Worker (free plan). Kompas calls it; it calls the Google
  Calendar API. It also fetches the verse of the day (section 7).
- **Google stays the source of truth.** Both devices read events from Google through the helper, so they always
  agree, including events added in Google or on the phone's own calendar.
- **In Kompas:** see events (Calendar month and week, Today, Home); create, change, delete events; turn a task
  into an event. Changes reach Google within seconds.
- **Repeating events** (owner's choice): changing or deleting one asks **"This event / All events"**, as Google
  does. "This event" changes only that occurrence in Google; "All events" changes the series. Deleting asks for
  confirmation and names what goes ("all 52 events of Sunday service").
- **Task → event** (owner's choice): **Make event** copies the task into a new Google event once (title, planned
  time, duration, description) and stores the event's id on the task (`eventId`). After that they are
  independent: changing or ticking the task does not change the event. A task with an `eventId` is not drawn
  again on calendars and agendas, so it never shows twice; the task screen shows "Event created" with a link.
- **Offline:** each device shows the events it last loaded (kept locally, not synced through OneDrive). Editing
  events needs a connection; the buttons say so when offline. Queuing offline event edits is a non-goal for now.
- **Google access:** one OAuth approval by the owner, stored in the helper as a refresh token (a Worker secret).
  The Google Cloud project is set to "In production" (unverified, personal use) so the approval does not expire
  after 7 days. Scopes: `calendar.events` and `calendar.calendarlist.readonly`. The owner sees Google's
  "unverified app" warning once and accepts it.
- **Only the owner can use it:** Kompas sends its Microsoft access token with each request. The helper checks it
  by asking Microsoft Graph for the app folder's drive and comparing the drive's owner with the one configured in
  the helper. It remembers a checked token until it expires. No extra password on the devices.
- **Which calendars:** the helper lists the owner's calendars; Settings in Kompas picks which ones show and which
  one new events go to (a shared setting in `.kompas/`).
- **Setup, done by the owner with step-by-step guidance:** a Cloudflare account, a Google Cloud project with an
  OAuth client, the one-time approval. Claude never enters passwords or keys.

## 7. Verse of the day
The helper ports obsidian_glass's `server/verse.js`: bible.com's Czech verse-of-the-day page gives the
reference, each verse's page gives the text in the chosen translation (default `509`, as now). Today's verse is
saved into the day file, so it stays readable offline and on later days.

## 8. Screens

Source: a survey of obsidian_glass's code (13 screens). Layouts, card order and wording follow obsidian_glass;
"→" marks where Kompas deliberately differs. Czech wording in the owner's content (journal questions, reviews,
songs) stays Czech; the interface stays English, as in obsidian_glass.

### 8.0 Shared data (stored in `.kompas/`, edited in Settings, synced)
- **Habits:** the owner's 7, in this order, with icon and colour: Work out 💪 #FF3B30, Bible 📖 #AF52DE,
  Journal ✍️ #FF9500, Vitamins 💊 #FFCC00, Learn something new 🧠 #007AFF, Selfcare 💆 #FF2D55, Quality time with
  family 👨‍👩‍👧 #34C759. Each has an optional "how I completed it" text (Bible's is labelled "Text I read").
  → The list is editable (add, rename, reorder, retire) instead of fixed in code; "N of 7" becomes "N of
  <number of habits>". A retired habit keeps its past ticks.
- **Journal questions:** the owner's 6 Czech questions (Co se dnes stalo…, Jak jsem se dnes cítil a proč…,
  Co mi udělalo radost nebo co bylo těžké…, Za co jsem vděčný…, Co jsem se dnes naučil…, Co chci zítra udělat
  jinak nebo lépe…), editable. Answers are stored by a question id, so rewording a question keeps old answers.
- **Vitamins:** the owner's 9 (Vitamin D, Omega 3, Psyllium, Zinek, Železo, Vitamin K, Ashwagandha, Kreatin,
  Magnesium), editable.
- **Areas: exactly three, Personal, Work, God** (owner, 2026-12-08), the same three as Home's Areas cards. Fixed
  in code, not edited in Settings. An area is shown by its **picture**, never by a colour dot: Personal
  `PERSONAL.webp`, Work `WORK.webp`, God `BIBLE VERSES.svg` (obsidian_glass has no God picture; Bible verses is
  the one Home's mockup uses), from `C:\OTHER\claude project obsidian_glass\craft-anything\icons\vault\home`,
  copied into the app's assets.
- **Collections: exactly eight, Food, Travel, Entertainment, Health & Fitness, Books, Money, Tools, Interesting**,
  each with its picture from the same folder. Fixed in code.
- **Calendars:** which Google calendars show, their area (Personal, Work or God), which one new events go to
  (section 6). Events keep their Google calendar colour, as in Google.
- **Bank holidays:** CZ and SK, computed in code (including Easter), shown on every calendar.
- **Other:** the owner's name for the greeting, verse translation, workout weekly goal.

### 8.1 Records (each one file; fields beyond the common `id`, `type`, `created`, `updated`, `tags`)
- **Day** (`days/YYYY-MM-DD.md`): habit ticks (by habit id), the habits' "how" texts, Bible text read,
  `verse` (verse of the day as saved), chosen workout routine, vitamins taken (list), journal answers (by
  question id), `weight` (kg), `sleep` (h), `steps`. Created the first time something is ticked or typed on that
  day. A day with no file shows "–", not 0, and is left out of percentages. **A day counts as started only once
  a habit, a number or a typed field is set** (builder's call): saving the verse of the day automatically does
  not count, so opening the app does not turn a missed day into 0 %.
- **Task:** `title`, `status` (open | active "In progress" | waiting | done), `priority` (high | normal | low),
  `area`, `due` and `planned` (date or date + time), `duration` (minutes: 15, 30, 45, 60, 90, 120, 180, 240,
  480), `completed` (date), `project` (id), `linked` (id of any record: a note, a song, a KD event…),
  `dependsOn` (list of task ids), `checklist` (list of {text, done}), `focusMinutes`, `focusLast`, `eventId` (after Make event), `source`
  (URL, when made from the Inbox), description in the body. Workout tasks also hold `routine` (id) and the
  session result (8.12). Derived, not stored: overdue, blocked, the board column.
- **Project:** `name`, `status` (active | on hold | done), `area`, `start`, `due`, `goal` ("What does done look
  like?"), `milestones` (list of {name, date, done}), `budget` (list of {item, price, status: Planned | Ordered
  | Paid}), `currency` (default Kč), notes in the body. Progress = done tasks / all tasks.
- **List** (Quick tasks, To buy): `name`, `items` (list of {text, done}).
- **Goal:** `name`, `area` (Personal, Work or God), `year`, `quarter` (e.g. 2026-Q4, or the whole year), `status` (active | done | dropped), `deadline`,
  `why`, `measure`, `keyResults` (list of {text, done}), `progress` (0–100, used when there are no key
  results), `achieved` (date). Progress = ticked key results / all, else `progress`.
- **Review** (week, month, quarter, year): the period, and the owner's Czech fields: week: Co se povedlo, Co bylo
  těžké, Za co jsem vděčný, Fokus na příští týden (checklist); month: Highlights, Lekce, Cíle na další měsíc
  (checklist); quarter and year: wins, lessons, Fokus (checklist).
- **Idea / clip** (Inbox): today's idea, plus optional `url`, `author`, `site` for a saved web page.
- Records for Work, Health, Routines and God are listed with their screens below.

### 8.2 Home
**Kompas opens here** (owner's choice), on the PC and the iPhone. Greeting "Good morning/afternoon/evening,
<name>." with the date, week number and a clock; phone: no clock; round buttons for Inbox (with count), Today, Settings and light/dark.
Right under the greeting: **a capture box**, focused when the app opens, which saves an idea to the Inbox on
Enter, so capture stays instant. Cards in order:
1. **Calendar:** month grid with week numbers (a week number opens that week's review, the month name the
   month's review); days with a day file marked; tap a day → Today for that date;
   "Last 7 days" strip of habit rings with % and arrows.
2. **Habits:** the big ring (one segment per habit) and today's habit toggles.
3. **Ongoing:** Tasks, Projects, Goals ("N active in <year>").
4. **God:** tiles for Bible verses, Worship, Sbor, Zamyšlení, then the verse of the day.
5. **Areas:** three cards, **Personal, Work, God**, each with a short line ("N notes · N projects",
   "N projects · N tasks", "Verses · Sbor · Worship"). Health and fitness and Routines are not area cards.
6. **Collections:** a card of picture tiles, **Food, Travel, Entertainment, Health & Fitness, Books, Money,
   Tools, Interesting** (one row of 8 on the PC, rows of 4 on the phone), pictures from obsidian_glass
   `craft-anything/icons/vault/home`.
Cards fold on the phone, remembered per device. The approved look is the second Home draft:
`docs/mockups/home2-pc.png`, `docs/mockups/home2-iphone.png` (built from obsidian_glass `homescreen.html`: its
font, clock size, calendar and tile sizes, the `craft-anything/icons` glyphs, and segmented habit rings in the
habit colours).

### 8.3 Today (any day)
Header with the date, "today" / "not started yet", previous / Today / next. Cards in order:
1. **Habits:** ring and the habit rows.
2. **Verse of the day:** editable; filled automatically for today if empty (section 7).
3. **Agenda:** "N events · N open tasks", + Add task; all-day events, then a timeline of timed events and timed
   tasks with a red "now" line; groups Overdue (today only), Due, Planned, with tick circles and focus button.
4. **Work out:** tick, routine picker (choosing one creates or moves a workout task for that day with a start
   time and duration), "how I completed it", Weight, Sleep, Steps.
5. **Bible:** tick and "Text I read". 6. **Learn something new**, 7. **Selfcare**, 8. **Quality time with
   family:** tick and "how I completed it". (→ cards follow the habit list, so a new habit gets a card.)
9. **Vitamins:** tick and the vitamin checklist "N of 9".
10. **Journal:** tick and the questions as growing text boxes, "N of 6 answered".
Everything saves as you type. Phone: cards stacked; PC: a grid.

### 8.4 Habits
Today card (ring, rows); Week card (rings per day, a habit × day grid where any past day can be ticked, totals);
Month card (calendar of rings, %); Year card: heat map (5 shades) → the 3D view is left out. Days without a day
file are grey.

### 8.5 Tasks (includes To-do)
- Header "N open across N projects · N overdue", Board / List switch, New task; tiles Open, Due this week,
  Overdue, Done this week; filters: area chips (All, Personal, Work, God), project, priority, text.
- **Board:** To do, In progress, Waiting (status waiting or blocked by an unfinished dependency), Done (last 14
  days, at most 20). Cards show project, priority, focus, tick, title, "Waits for…", due (red when overdue),
  checklist n/m, area. Drag between columns changes status (touch: hold about 0.3 s first); dropping in Done
  sets `completed`.
- **List:** Overdue, Today, This week, Later, No date, folded "Done in the last two weeks".
- **To-do:** the **Quick tasks** and **To buy** lists as checklist cards at the bottom (add, tick; open items
  first). → obsidian_glass's old To-do month view became the Calendar (8.10); not built twice.
- **Task screen:** status and priority switches, area, project, linked record, big tick; description; Planned
  and Due (date + time), duration with end time; checklist with progress; Depends on (tasks of the same
  project, loops refused, warnings "Waiting for…" / "Planned to start before X is due"); Blocks; files (8.13);
  → "Add to Google Calendar" becomes **Make event**, which creates a real Google event through the helper (copied
  once, section 6);
  delete with Undo.
- **New task** dialog: title, linked record, project, area, priority, planned, due, time, duration. Reachable
  from every "+" in the app.
- **Focus timer:** a play button on every task starts a 25-minute timer shown as a floating pill on every
  screen (pause, −5 / +5 min, stop, mark done); minutes are added to the task. Kept on the device while running.

### 8.6 Inbox
Today's quick capture stays at the top and keeps the two-tap rule. Below, waiting items (ideas and saved pages,
newest first) with: **Make task** (title, due, area; the item's text and link go into the task, the item is
archived), **Make note**, **Move to** (a project or an area), **Archive**, delete with Undo. "N to go through"
or "Inbox zero"; search when there are more than 6.
→ obsidian_glass's items came from the Obsidian Web Clipper. In Kompas a page is saved by pasting its link into
the capture box (the title is the link until edited); a "Share to Kompas" button on the iPhone is not possible
for a Home Screen web app.

### 8.7 Projects
- **List:** "N active · N open tasks · N overdue", New project (name, area); filters All / Personal / Work and
  Active / Done / All; card per project with status, due, overdue count, progress ring, "Next up" (3 tasks),
  task and file counts, Add task.
- **Project screen:** name, area, started, status switch, due, progress ring; Goal; **Timeline** (one row per
  dated task, milestones as diamonds, due and today lines, dependency arrows; scrolls sideways on the phone);
  Tasks grouped Overdue, Blocked, Upcoming, No date, Done; Files; Milestones (add, edit, tick, delete); Budget
  (item, price, status; Total / Paid / Left); Notes.

### 8.8 Personal
Header with "N goals · N open tasks · N projects"; tiles Open tasks (area Personal), Overdue, Goals <year>, Day
streak; quick links This week, This month, This quarter (open or create that period's review); parts tiles
Tasks, Projects, Goals, Journal, Habits, Calendar, each opening that screen filtered to area Personal; cards
Goals <year> (up to 5 with progress), Journal (streak, habit % for 30 days, 7-day rings), Tasks (Overdue,
Today, Next 7 days), Next 7 days (events), Projects.
**Journal archive:** Today / This week / This month buttons; Days (last 10 with ring, verse snippet and
"n/7 · n/6 journal", Show all); Weeks (last 8 with habit bar and "review written"); Months.

### 8.9 Work
Hub: tiles Projects, Open tasks, Overdue; Projects (Work only, with due and progress), Tasks (grouped, with
tick), Next 7 days (Work events). → No offers, orders or contacts (owner's choice).

### 8.10 Calendar
- **Month:** month name, "N events", previous / Today / next, Month / Week, New task; filters: area chips,
  Tasks on/off, Events on/off, calendar legend. Grid from Monday: today in blue, a dot for days with a day file,
  holidays in red with their name, "+" per day to add a task, multi-day events as bars, events and tasks as
  lines ("+N more"); phone: dots instead of lines. **Day panel:** events, timeline with "now", untimed tasks,
  the day's habit ring.
- **Week:** PC: hour grid 07:00–21:00 (grows to fit), overlapping events side by side, now line, all-day row;
  phone: a strip of 7 days and a card per day.
- **Event screen** (→ new, since events are now editable): title, start, end, all day, calendar, location,
  description; save and delete go to Google through the helper. Offline: read-only with a note.

### 8.11 Health and fitness
Header "N workouts this month · N-day streak" (a streak may start yesterday). Workouts card: this week vs the
weekly goal, this month, last 30 days, streak, 7 tappable day rings. Recent workouts (routine and notes). Weight,
Sleep, Steps cards: latest, 7-day average, change from last week, 14-day bars, a Today input. Routines list
(type, length, difficulty, times done). Next 30 days: training events. → Training events are found by calendar
(a calendar marked "training" in Settings) or by title words as in obsidian_glass (gym, workout, běh, plavání,
jóga): builder picks, and the words are editable.

### 8.12 Routines and the workout timer
- **Routine** record: `name`, `type`, `length`, `difficulty`, `equipment`, `format` (sets | AMRAP), `timeCap`
  (5–60 min, default 20), `exercises` (list of {name, sets 1–20, reps or time like "12" / "45 s", rest, note,
  media}).
- **Routine screen:** format switch, stats (exercises, sets, estimated minutes, times done, best AMRAP rounds),
  Start, the fields above, the exercise rows (edit, reorder, delete), past sessions (last 8).
- **Session (timer):** sets mode (set n of m, target, media, clock, Start set / Done set, rest countdown with
  +15 s and Skip rest, pause, stop, skip set, progress) and AMRAP mode (one countdown, rounds, ticks). Beeps,
  vibration and keeping the screen on where the iPhone allows it. A running session survives leaving the screen
  and a reload. Finish → saved to the workout task (`minutes`, sets log, done count or rounds) and the Work out
  habit is ticked for that day.
- **Media:** a GIF or short video per exercise, uploaded once (8.13).

### 8.13 Files (tasks, projects, exercise media, God materials)
Files are uploaded to `Apps/Kompas/files/` in OneDrive and referenced by id from the record. They are not
copied into each device's offline store: opening one needs a connection (thumbnails may be cached). → E-mail
(.msg/.eml) conversion is a non-goal.

### 8.14 God
- **Records:** `verse` (saved verse: reference, date, theme, text), `study` (theme, reference, notes),
  `reflection` (title, kind: devotional | sermon | topic, key verse, text, `readOn` date), `lesson` (Sobotní
  školka: date, title, goal, age, text, verse, main idea, plan as list of {step, minutes}, materials),
  `kdEvent` (name, dates, theme, program by day, teams as list of {team, who, notes}), `song` (title, author,
  key, tempo, time signature, language cs | sk | en, style, pace, themes, use, verse, order e.g. "V1, REF, V2,
  REF", favourite, links: YouTube, PDF, PPTX; lyrics by part and chords in the body), `setlist` (name, date,
  place, band, songs as list of {song id, key, singer, note}, verse/word between songs).
  → Fresh data has one clean layout, so obsidian_glass's parsers for Notion-era layouts are not needed.
- **God home:** Open Bible; verse of the day with "Save to Bible verses"; Bible reading (streak, this week);
  tiles Bible verses, Zamyšlení (N not read), Worship (songs, next setlist), Sbor (next Školka); Coming up
  (church events: by calendar or title words, as in 8.11); Keep going (unread reflections, open church tasks).
- **Bible verses:** All / Study passages / Daily verses / Saved; New study.
- **Zamyšlení:** library by kind, "Not read", today's reflection (one per day, cycling), mark read, reading
  time, New reflection.
- **Sbor:** next Školka lesson with its timed plan; church tasks (area God); Školka lessons; KD events with
  program, teams and tasks; New lesson, New KD event.
- **Worship:** songs (search ignoring accents, favourites, "without key"), setlists (upcoming highlighted),
  upcoming worship events; New song, New setlist (songs picked in order). **Song screen:** facts, order, lyrics
  by part, Chords view, **Stage view** (large text to sing from), where it was played, themes.

### 8.15 Goals
List by year and quarter with chips by area; card per goal with its area's picture, status, deadline and progress
(key results ticked, or the slider). **Goal screen:** name, area, year / quarter, status, deadline, Why,
Measure, key results (add, tick, edit, delete) or the progress slider, achieved date; projects and tasks of the
same area this year as context (builder's call). New goal from the list, Home and Personal.

### 8.16 Reviews (week, month, quarter, year)
Opened from Personal's quick links, the journal archive and Home's calendar (week number, month name); created
the first time it is opened and written in.
- **Week:** a habits × day grid for the week, overview ring, tasks due and done, events; the four Czech fields.
- **Month:** habit calendar with rings, overview, weeks list, tasks; Highlights, Lekce, Cíle na další měsíc.
- **Quarter and year:** habits by month as bars; "In numbers" (day files, habit %, tasks done, projects
  finished, events, goals achieved); goals of the period; wins, lessons, Fokus.

### 8.17 Collections: one hub each
**Every collection has its own hub, laid out as in obsidian_glass** (owner, 2026-12-08). Source:
`C:\OTHER\claude project obsidian_glass\public\js\views\collections.js`, `money.js`, `fitness.js`. The full
inventory (every card, field, value list and empty text) is kept with this doc as
`docs/superpowers/specs/2026-12-08-collections-inventory.md` and is part of this spec. Reached from Home's
Collections card, the sidebar (PC) and the Collections tab (phone).

**Shared hub layout:** header with the collection's picture, title, a one-line count subtitle, its buttons and a
Home pill; a 12-column grid of glass cards (spans as in the inventory, full width on the phone), each with a
title, a count badge and an empty-state sentence. Filter chips are single-select with "All". Covers: an image
(`cover`, a file or https URL) or a coloured gradient card with the title (colour from a hash of the title). Star
ratings 1–5 (tap the current star to clear). Item pages (book, recipe, film/series/album, place) have a head card
(cover left, controls right) above field sections; edits save on change. Tools and Interesting items open as
plain notes. Statuses and categories keep the owner's Czech values (`chci číst`, `Snadné`, `příroda`…).

- **Food:** subtitle "N recipes · N tips · N ready in 30 minutes"; Random recipe, New tip, New recipe. Category
  chips (breakfast, lunch, dinner, dessert, sauce, traditional, Kristina); Recipes photo grid (time · difficulty ·
  servings); Tips and tricks; Ready in 30 minutes; Difficulty bars (Snadné / Střední / Náročné); Recently added.
  Recipe: time, difficulty, servings, link to the original, photo, categories; Ingredients, Steps, Notes.
- **Travel:** subtitle "N regions · N places · N visited"; New place. Type chips (příroda, výhled, jídlo,
  ubytování, památka, muzeum, pro děti); Regions tiles with a visited bar (each opens a region page); **Map**
  (always the drawn map, online and offline: Czechia outline, 10 cities, pins by GPS, orange = want to go,
  green = visited, zooms to a region on its page; no OpenStreetMap or other map service, owner 2026-12-08);
  Want to go; Best rated; Recently visited. Place: region, type, Want to go | Visited (Visited writes today),
  rating, visited date, GPS with a Mapy.cz button, link, short note, photo; Why go, Notes from the trip.
- **Entertainment:** films, series and albums; subtitle "N films · N series · N albums"; New. Kind chips (All,
  Films, Series, Music); Watchlist covers; In numbers; Music to listen to; By genre bars; Recently seen or heard;
  Best rated. Item: type, status (want / watching for series / seen or heard), rating, artist (music), year,
  genre, cover; Favourite tracks (albums), Impression.
- **Health & Fitness:** the hub in 8.11, plus a **Sections** card (Health, Fitness, Supplements, Jídelníček).
- **Books:** subtitle "N reading · N read in <year> · N on the list"; New book (title, author, number of
  chapters, status). Reading now; Books in <year> stats; Want to read covers; To put into practice (open ticks
  from all books, tick here); Recently finished; A quote from your books (Another); All books with status chips.
  Book: status (Want to read | Reading | Read, filling the started / finished dates), rating, author, year,
  dates, "Read in N days", cover; Main idea, Chapters (name, summary, notes; add / remove), Key ideas, Quotes,
  To put into practice (checklist).
- **Money:** subtitle "X Kč left to spend in <month> after planned bills"; Import bank CSV, Update prices, New
  note. Cards: Total wealth (stocks + crypto + children's savings, gain %), Cashflow (month / 12 months chart),
  Stocks, Crypto, Children's savings, Budget, Spending donut, Planned expenses, Transactions, Notes; each opens
  its detail screen (wealth, cashflow, stocks, crypto, kids, budget, planned, transactions) with the tables and
  edit sheets in the inventory. Bank CSV import works in the app (any Czech bank: delimiter and column guessing,
  Windows-1250, duplicates skipped by id). The 11 categories with their colours and the default rules are kept.
  **No Business card** (no iDoklad, offers or orders).
- **Tools:** subtitle "N tools in N categories"; Add tool. Search; category chips; Pinned; To sort (pick a
  category); one card per category (Claude skills, AI, Design – resources, Design – apps, Development,
  Productivity, Websites) of tool cards: letter badge, name, host, pin star, one-line description, a command chip
  that copies, Open link. Tool: category, what it's for, web address, command, pinned. Inbox items with a link
  can be moved here (Move to → Tools).
- **Interesting:** obsidian_glass had no hub for it, only the folder list. Kompas gives it that: "In this folder"
  with + New note, sub-folder tiles, and note cards (cover, title, up to 3 tags, date), newest first. Builder's
  call, to be confirmed by the owner when the stage starts.

### 8.18 Settings (additions)
Habits, journal questions, vitamins, calendars (8.0); the name for the greeting; verse translation;
workout weekly goal; training and church calendar or title words. Existing account, sync and appearance stay.

## 9. Navigation
- **PC (wide):** the sidebar lists every section, as in obsidian_glass and as Kompas's sidebar does today.
- **Both open on Home** (owner's choice), with the capture box focused (8.2).
- **iPhone (narrow web):** five bottom tabs: **Home, Ongoing, Areas, Collections, Calendar** (owner,
  2026-12-08). **Ongoing** lists Tasks, Projects and Goals; **Areas** lists Personal, Work and God;
  **Collections** shows the eight tiles. Today and Tasks are deliberately not tabs: Today and the Inbox are
  round buttons at the top right of Home (with Settings and light/dark), Tasks is Ongoing → Tasks. Habits,
  Routines, Notes open from Home's cards.

## 10. Stages
Each stage is usable on its own and is checked on the PC and the iPhone before the next.

0. **Foundation:** day files, the in-memory index, field-by-field merge (5.3), shared settings in `.kompas/`,
   the five-tab navigation (Home, Ongoing, Areas, Collections, Calendar) opening on Home (a placeholder with the capture box).
1. **Base:** Home, Today, Habits; Inbox restyled to obsidian_glass's look.
2. **Work:** Tasks (board and list, task screen), To-do, Projects.
3. **Calendar:** the helper (setup with the owner), month and week views, events in Today and Home, verse of
   the day.
4. **Areas:** Personal, Work, Goals, the reviews (Home's Collections tiles open a "coming later" page until 7).
5. **Health and fitness:** the hub, Routines, the workout timer.
6. **God:** Bible verses, reflections, church, worship songs and setlists.
7. **Collections:** Books, Food, Entertainment, Travel (map), Tools, Interesting.
8. **Money:** the hub, detail screens, bank CSV import, prices through the helper.

## 11. Risks to check first
1. **Merge on day files** (stage 0): tick different habits on both devices offline, then sync both; nothing may
   become a conflict, nothing may be lost.
2. **Index start-up time** with a few thousand generated files on the iPhone.
3. **Google approval lasting** (stage 3): the helper still reads events 8 days after setup.
4. **bible.com** still answering the helper (it refuses some clients today).
5. **Stock and crypto prices** (stage 8): Yahoo Finance does not allow calls from a web page, so the calendar
   helper gets a prices route (Yahoo Finance for stocks, ETFs and exchange rates, CoinGecko for crypto in Kč).
   Check that Yahoo still answers a Cloudflare Worker before building the stock screens.
6. **Money's month files** hold many rows in one file; two devices importing the same month offline must merge
   by transaction id, not become a conflict copy.

## 12. Left to the builder
- Component structure, file names in `src/`, and how screens share code.
- Exact field names in frontmatter, as long as section 8's fields are all there and documented in code.
- How the index is cached, if at all.
- Visual details beyond obsidian_glass's layout, within the existing glass tokens.

## 13. Owner's answers (2026-12-08)
Repeating events ask "This event / All events"; Make event copies once; Kompas opens on Home with a capture box;
Work is projects, tasks and events (no offers); Goals and reviews are kept.
After the second Home draft: Areas on Home are Personal, Work and God only; Collections come back with eight
tiles (Food, Travel, Entertainment, Health & Fitness, Books, Money, Tools, Interesting); the phone tabs are Home,
Ongoing, Areas, Collections, Calendar, with Today, Tasks and Inbox left out of the tab bar.
Areas everywhere are exactly Personal, Work and God, shown by their pictures, never by colour dots; the eight
collections are fixed; everything matches Home (owner, 2026-12-08).
Every collection has its own hub, designed as in obsidian_glass (8.17); Money without the Business card.
