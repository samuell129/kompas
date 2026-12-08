# Stage 2 check: Tasks, task screen, focus timer, Projects

Plan: `docs/superpowers/plans/2026-12-08-stage-2-work.md`. Branch `stage-2`, merged into `main` and deployed to GitHub Pages on 8 December 2026 (commit `b1a3aae`); the owner's device check below is still to do.

## Verified on the PC (local web app, 8 December 2026)

The local web app holds the owner's real data and syncs it to OneDrive, so screens were **looked at,
not clicked**. Nothing was created, ticked, moved or deleted there, and no focus timer was started. The
owner's data has no tasks or projects yet, so the filled-in Board, task screen, project screen and
timeline were **not** seen in a browser. Their write paths are covered by automated tests instead
(`npx jest --maxWorkers=2`: 512/512 after the final review's fixes, 530/530 after the follow-up batch (keyed checklist, Undo on removals, project Delete, linked notes, Make task Undo, page-hide saves, "Opening…", counts, price parsing); `npx tsc --noEmit` and `npx expo lint` clean).

| Screen | Seen in the browser | Writes covered by tests |
|---|---|---|
| Tasks | header line, four tiles, filters, Board/List switch, Quick tasks and To buy cards | List groups (overdue, today, this week, later, no date); "Done in the last two weeks"; filters and search; Board columns and Move to …; ticking marks done with `completed`; list items add, tick and remove, two devices adding offline merge |
| New task | — | prefills (project, area, planned, Inbox link); empty title refused; project and linked pickers; date and time checks ("Not a date", "Not a time") |
| Task | — | status, priority, area, project, linked, description, planned/due/duration and "Ends at"; checklist; Depends on refuses a loop ("That would make a loop"); a pointer to a deleted record opens without an error; Delete with 5 s Undo |
| Focus timer | — | 25:00 from ▶; pause/resume; −5 never below 0; a stored timer read back after a reload; Stop adds the whole minutes once and sets `focusLast`; Mark done; a new timer stops the old one |
| Projects | header "0 active · 0 open tasks · 0 overdue", area chips, Active/Done/All, "No projects here yet" | New project writes `projects/<name>.md` with status active and start today; filters; progress %; Next up; budget totals |
| Project | — | status, milestones add/tick/remove, budget add and Total/Paid/Left, tasks grouped Overdue/Blocked/Upcoming/No date/Done, timeline rows, range and arrows, "This project is gone" |
| Inbox | rows now show Make task / Move to / Make note / Archive / Delete | Make task from a link fills title, text and `source` and archives the idea; Move to puts the idea in `notes/` with `project` |
| Today | the Agenda card | Overdue (today only), Due, Planned; "N open tasks"; "Nothing planned"; + Add task prefills the day |
| Home | — | Ongoing: open tasks and active projects (on hold not counted) |

Found and fixed on the way (each with a test that failed first, or a check that failed):
- Typed text could be lost if the app went to the background within 400 ms (now saved on page hide).
- `/day/2026-13-45` opened a day that does not exist (now shows today).
- On Windows `Timeline.tsx` and `timeline.ts` are the same file name, so the pure part is `timelineData.ts`.

## The owner's check on the real devices (after a deploy, only with the owner's go-ahead)

Reload the installed web app twice after a deploy (the service worker keeps the old version once).
Make a test task and project for these, and delete them afterwards.

1. **Two devices, one task (spec risk).** Turn both devices offline.
   - iPhone: set the task's status to **In progress**; add **Milk** to To buy.
   - PC: add a checklist item and type a line in the description of the same task; add **Bread** to To buy.
   - Go online and sync both (Settings → Sync now on each, then once more on the first).
   - Expect: one task file with the status, the checklist item and the description; To buy has Milk and
     Bread; **no** conflict.
2. **Drag.** PC: drag a card from To do to In progress on the Board. iPhone: hold a card about half a
   second, then drag it to Waiting; the page must not scroll while dragging.
3. **Focus timer.** Start ▶ on a task on the iPhone, wait two minutes, close the app completely
   (swipe it away), reopen: the pill shows the right time left. Press **Stop**: the task shows
   "Focused 2 min"; press nothing else, reload: still 2 (added once).
4. **Make task from a link.** Share or paste a link into the Inbox, press **Make task**, Create: the
   task has the link in its source, and the idea has left the Inbox.
5. **Timeline on the phone.** A project with three dated tasks (one depending on another) and a dated
   milestone: the timeline scrolls sideways, bars, the diamond, the red due line, the dashed today line
   and the arrow show.
6. **Pill placement.** On the iPhone the focus pill sits above the tab bar and does not cover it; on a
   wide PC window it sits at the bottom.
