# Kompas: feel, motion and usability review (22 Dec 2026)

Skills: expensive-feel, improve-animations, ux-heuristics. 18 screens at 390 and 1300 px with 500 test
files, plus Ctrl+K, ticking and dragging a task. Version 02643e1. Not covered: a real iPhone, the PC app,
signed-in data, dark mode. Nothing in the app was changed.

Severity: 3 major, 2 minor, 1 cosmetic. [Certain] = seen, measured or read in the code.

Fixed since: 1–4 (part 1), 5–11 (part 2), 12–17 and the tick pop (part 3), all 22 Dec. Not built: the ring filling, a finish when all habits are done. 17 measured: 138 KB less at start (gzip), 15 %. The browser box stays for calendar events, workouts, tags, folders and people.

## Usability: 6/10

| # | Sev. | Finding | Where | Fix |
|---|---|---|---|---|
| 1 | 3 | Failed saves are silent: a tick, a moved task, a book or a goal that didn't save only writes to the console. Notes do say "Not saved". [Certain] | 22 `console.warn` places: `useFixedWriter.ts:28`, `ItemScreen.tsx:53,69`, `HabitsScreen.tsx:99`, `TasksScreen.tsx` (move), `hubParts.tsx:62` … | One shared "Not saved, Try again" message |
| 2 | 3 | Deleting a note, reflection, verse, song, book, recipe or routine has no Undo, only the browser's own box. Tasks, projects and goals have a 5 s Undo. [Certain] | `NoteEditor.tsx` onDelete, `ItemScreen.tsx:106`, `GodItemScreen.tsx:168`, `RoutineScreen.tsx`, `confirm.ts` | Same Undo everywhere; own dialog where a question is still needed |
| 3 | 3 | Ticked, selected and open states are not told to screen readers on the web: react-native-web ignores `accessibilityState`. [Certain] | 66 places in 47 files | `aria-checked/selected/expanded/disabled`, plus a test that forbids the old prop |
| 4 | 2 | A task ticked by mistake jumps to Done with no Undo. In the list, Done is folded at the bottom. [Certain] | `TasksScreen.tsx`, `TaskRow.tsx` | "Done, Undo" for 5 s |
| 5 | 2 | "Due today" lists tasks planned for today that were due weeks ago ("Due 7 Nov"). [Certain] | `DayPanel.tsx:180,226` | Head it "Tasks today", or split Planned and Due |
| 6 | 2 | Home and the area pages disagree: Home says Personal has 4 projects and Work 75 tasks; the pages say 2 projects and 25 open tasks. Home counts done ones too. [Certain] | `HomeCards.tsx:153-163` | Count open tasks and active projects |
| 7 | 2 | One page, three names: the button "Today" (Personal, Work, Health), "Daily note" (Home, page title), and in Calendar "Today" does something else. [Certain] | `PersonalScreen.tsx:109`, `WorkScreen.tsx:106`, Health header | Call it "Daily note" everywhere |
| 8 | 2 | The chosen filter is white on near-white in Tasks, Projects and Calendar, but blue in Goals, Books and Food. [Certain] | filter chips | Blue everywhere |
| 9 | 2 | On the phone Inbox, Notes, daily note and Settings are reachable from Home only by icons without names (names show on hover, which a phone hasn't). [Certain] | `HomeHeader.tsx` | Names under the icons, or a row of named buttons |
| 10 | 1 | Goals: empty page shows a 0 % ring, "New goal" and "Add a goal"; the PC sidebar highlights Projects. [Certain] | `GoalsScreen.tsx`, `GlassTabBar.tsx` | One button, no ring at zero, Goals in the sidebar |
| 11 | 1 | Task page: priority and area have no labels ("Low" of what?). [Certain] | `TaskScreen.tsx` | Small labels, as the fields below have |

## Motion and feel

| # | Sev. | Finding | Where | Fix |
|---|---|---|---|---|
| 12 | HIGH | Ctrl+K search fades in over 250 ms every time; a keyboard shortcut should be instant (typing works at once). [Certain, measured] | `SearchSheet.tsx:195` | `animationType="none"` |
| 13 | MED | Two kinds of press: main buttons shrink to 97 % over 120 ms, about 68 others jump to 60-70 % opacity with no transition. [Certain] | `pressed && { opacity: 0.6 }` across src | Shrink for buttons, soft background for rows, 100 ms |
| 14 | MED | The Undo message appears and disappears with no motion, so it is easy to miss. [Certain] | `UndoToast.tsx`, `PendingRemove.tsx` | 200 ms rise and fade; fade only with reduced motion |
| 15 | MED | Dialogs only fade in. [Certain] | 12 `Modal animationType="fade"` | One shared dialog: from 96 % size, 200 ms ease-out |
| 16 | LOW | A dragged card springs back also with Reduce motion on. [Certain] | `Board.tsx:89` | Return at once when reduced |
| 17 | LOW | `react-native-reanimated` loads at every start but nothing uses it. Its size is not measured. [Certain that it is unused in src] | `app/_layout.tsx:6` | Remove, measure |

Missed chances: a small pop when a habit or task is ticked; the ring filling instead of jumping; a short
finish when all habits are done or a focus session ends.

## Right already, leave alone

Tabs, page menu and right-click menu open instantly. Main buttons press at 97 % / 120 ms. A dropped card
lands in its column within about 80 ms. The page name fades by opacity only. Reduced motion is respected in
buttons, header and wallpaper. Every visible button has a name. Search from anywhere, back works.

## Checked and dropped

- "A dropped card flies back first": wrong, measured.
- "Home" buttons on collections repeat the sidebar: the owner asked for them on 20 Dec.
