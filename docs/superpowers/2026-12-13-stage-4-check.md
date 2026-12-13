# Stage 4 check: Areas, Personal, Work, Goals, reviews, the journal archive

Plan: `docs/superpowers/plans/2026-12-13-stage-4-areas.md`. Branch `stage-4`, not merged or deployed yet.
Started before Stage 3's iPhone check, on the owner's go-ahead (they chose "Native" after being told the
check was still open).

## What is new

- **Areas tab** (phone) and **Areas** on Home: Personal opens **Personal**, Work opens **Work**, God
  still says it comes in stage 6.
- **Personal:** the header line, tiles (Open tasks, Overdue, Goals 2026, Day streak), This week / This
  month / This quarter, buttons to Tasks, Projects, Goals, Journal, Habits and Calendar (filtered to
  Personal), and cards for goals (with New goal), the journal, tasks, the next 7 days and projects.
- **Work:** tiles (Projects, Open tasks, Overdue), Work projects with progress, Work tasks by when they
  are due (with a tick), and the next 7 days of Work calendars.
- **Goals:** a list by year (‹ 2026 ›) in Whole year and Q1–Q4, with area chips and New goal; a goal
  screen with area, year, quarter, status, deadline, Why, Measure, key results (or, with none, a
  Progress bar you tap), the achieved date, and Context.
- **Reviews:** `/review/2026-W50`, `2026-12`, `2026-Q4`, `2026`. Week: a habits × days grid, the week's
  percent, tasks and events. Month: a habit calendar, weeks (with "review written"), tasks. Quarter and
  year: habits by month, In numbers, goals. Each has the owner's Czech fields and a checklist. On Home,
  a week number opens that week's review and the month name the month's.
- **Journal archive** (`/journal`): Today / This week / This month, the started days, the last 8 weeks
  and 6 months.
- A project now records the day it is marked Done (`finished`), so the quarter and year reviews can
  count finished projects. A project marked done before this change counts by the day its file was last changed.

## Files in OneDrive

- `goals/<name>.md` (`type: goal`): `name`, `area`, `year`, `quarter` (for example `2026-Q4`; none means
  the whole year), `status`, `deadline`, `why`, `measure`, key results as `kr-<key>` / `krDone-<key>`,
  `progress`, `achieved`.
- `reviews/2026-W50.md`, `reviews/2026-12.md`, `reviews/2026-Q4.md`, `reviews/2026.md` (`type: review`):
  the text fields (`wentWell`, `hard`, `grateful`, `highlights`, `lessons`, `wins`) and the checklist as
  `focus-<key>` / `focusDone-<key>`. A review file appears only once something is written in it.

## Automated checks

`npx jest`: 102 suites, 941/941 passed. `npx tsc --noEmit` and `npx expo lint` are clean.

## Seen on the PC (local web app, not signed in, 13 December 2026)

Looked at only, nothing tapped: Areas (three cards), Personal (tiles, links, cards, empty states),
the week review 2026-W50 (habit grid of "–", "Sign in to OneDrive to see events") and Q4 2026 (bars, In
numbers, Goals, Wins). No console errors.

## The owner's device check (PC, then iPhone)

1. **Areas:** on the iPhone open the **Areas** tab: Personal, Work, God. Personal opens Personal, Work
   opens Work, God says stage 6. On the PC, Home's Areas cards do the same.
2. **Personal numbers:** the tiles count only Personal tasks, goals and projects; Day streak counts the
   days you ticked something, up to yesterday if today is still empty.
3. **Filtered parts:** from Personal, Tasks, Projects and Calendar open with the **Personal** chip
   selected and no Work items; tapping All shows everything.
4. **New goal:** on Personal press **New goal**, name it, Create. It opens the goal with area Personal
   and year 2026, and appears under **Goals 2026** and in **Goals** (Ongoing → Goals).
5. **Key results on two devices:** add two key results on the PC. Tick the first on the iPhone and the
   second on the PC, then let both sync. Both stay ticked, the ring shows 100 %, and there is no
   conflict copy.
6. **Progress without key results:** on a goal with no key results, tap the 60 % step; the ring shows
   60 %.
7. **Done:** set the goal to **Done**; the Achieved date shows today. Back to **Active**; it goes.
8. **Week review:** on Home tap this week's number. You get "Week 50 · 7–13 Dec 2026" (or the current
   week). Days you didn't open show "–" and are left out of the percent.
9. **One review, two devices:** write **Co se povedlo** on the PC and tick a **Fokus na příští týden**
   item on the iPhone the same day. After sync, both are in `reviews/<week>.md`, with no `-2` file.
10. **Month review:** tap the month name on Home. The calendar shows rings on started days, and the
    week you reviewed says "review written".
11. **Quarter and year:** from Personal → **This quarter**, and then › / ‹. The In numbers figures look
    right: tasks done and goals achieved inside the quarter only. Events shows "–" until the calendar
    has loaded every month.
12. **Journal archive:** Personal → **Journal**. Days lists started days, newest first, each with
    "n/7 · n/6 journal". Weeks and Months show percents and "review written".
13. **Work:** Work shows only Work projects and tasks; ticking a task there marks it done.
14. **Opening a review writes nothing:** open a past week's review and leave without typing. No new
    file appears in OneDrive `reviews/`.
