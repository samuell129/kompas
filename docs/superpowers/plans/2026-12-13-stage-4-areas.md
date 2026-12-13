# Stage 4 — Areas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Areas stage: Personal and Work hubs, Goals (list and goal screen), the journal archive, and week, month, quarter and year reviews. They're reachable from the Areas tab, Home and Personal, and replace the "coming later" pages for them.

**Architecture:** Goals are records like tasks: one file each in `goals/` with a ULID `id`, written through the existing record service. Reviews are fixed-path files like day files, at `reviews/2026-W50.md`, `reviews/2026-12.md`, `reviews/2026-Q4.md` and `reviews/2026.md`, so both devices write the same file and the sync merges it field by field. All period maths (ISO weeks, months, quarters) and area numbers (streak, counts, progress) are pure functions in `src/reviews/period.ts`, `src/goals/goal.ts` and `src/areas/areaStats.ts`; screens only read the index and render.

**Tech Stack:** Expo SDK 58, Expo Router, React Native Web, TypeScript, Jest (jest-expo, RNTL v14). No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-08-kompas-life-screens-design.md`: sections 5.1 (`goals/`, `reviews/`), 5.3 (merge), 8.1 (Goal, Review records), 8.2 (Home links), 8.8 (Personal and the journal archive), 8.9 (Work), 8.15 (Goals), 8.16 (Reviews), 9 (navigation), 10 (stage 4), 13 (owner's answers).

## Global Constraints

- **Gate:** start Task 1 only after the owner has done the iPhone part of Stage 3's check (`docs/superpowers/2026-12-08-stage-3-check.md`; items 13–18 wait for a friend, as the owner decided on 2026-12-13), or the owner has said to go ahead anyway. Spec 10: "Each stage is usable on its own and is checked on the PC and the iPhone before the next."
- Branch `stage-4` off `main`. Push, merge and deploy only with the owner's go-ahead each time.
- Areas everywhere are exactly `personal`, `work`, `god` (`AREAS` in `src/settings/sharedSettings.ts`), shown by their pictures (`AreaPicture`), never by colour dots (spec 13).
- Two devices editing one file must merge, not conflict (spec 5.3): every checklist (key results, review focus items) is stored as keyed field pairs through `src/tasks/lists.ts` (`addItem`, `tickItem`, `renameItem`, `removeItem` with an `ItemKeys`), never as a YAML list.
- A day with no file, or not started (`dayStarted`), shows "–" and is left out of every percentage and average (spec 8.1).
- Review field labels are the owner's Czech, verbatim: week **Co se povedlo**, **Co bylo těžké**, **Za co jsem vděčný**, checklist **Fokus na příští týden**; month **Highlights**, **Lekce**, checklist **Cíle na další měsíc**; quarter and year **Wins**, **Lessons**, checklist **Fokus**.
- A review file is created the first time something is written in it, never on open (spec 8.16).
- Work has no offers, orders or contacts (spec 8.9, 13).
- Interface English apart from the Czech labels above; single quotes, print width 140 (`npx prettier --single-quote --print-width 140 --write <file>` only on files you change). `npx tsc --noEmit` and `npx expo lint` clean before a task is done.
- Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Never write test data into the owner's web app (it syncs to their OneDrive); browser checks only look.

## Review Focus

1. **ISO week at the year's edge:** 31 Dec 2026 and 1 Jan 2027 both belong to `2026-W53`; 30 Dec 2024 belongs to `2025-W01`. A week number tapped on Home opens that ISO week, not one in the wrong year (Task 1 test).
2. **The same review written on both devices:** the PC writes "Co se povedlo", the iPhone ticks a focus item the same day; after sync, both are there and no `-2` or conflict copy appears (Task 1 test through `isFixedPath` and `mergeNote`).
3. **Days with no file:** a week with 3 started days and 4 missing days shows "–" for the missing ones, and its percentage is the average of the 3 (Task 7 test). Personal's journal card does the same for 30 days (Task 10 test).
4. **Streak when today hasn't started yet:** at 8:00, before anything is ticked, yesterday's run still counts; one missing day ends it (Task 3 test).
5. **A goal with all key results deleted:** its progress falls back to the saved `progress` value, or 0 % when there is none. Ticking two key results on two devices merges (Task 2 test).

---

### Task 1: Periods and review files

**Files:**
- Create: `src/reviews/period.ts`, `src/reviews/reviews.ts`, `src/reviews/useReview.ts`
- Modify: `src/model/paths.ts` (add the review pattern to `FIXED`), `src/notes/NotesContext.tsx` (add `reviews`, created like `days`; export `useReviews`)
- Test: `tests/reviews/period.test.ts`, `tests/reviews/reviews.test.ts`

**Interfaces:**
- Consumes: `dayKey`, `parseKey`, `addDays` (`src/days/dates.ts`), `updateFixedFile`, `findByPath` (`src/model/fixedFile.ts`), `ItemKeys`, `keyedItems` (`src/tasks/lists.ts`), `mergeNote`, `isFixedPath`.
- Produces:
  - `type PeriodKind = 'week' | 'month' | 'quarter' | 'year'`
  - `interface Period { kind: PeriodKind; key: string; label: string; days: string[]; start: string; end: string }`. `days` are day keys from `start` to `end` inclusive.
  - `parsePeriod(key: string): Period | null`. Accepts `YYYY-Www` (01–53, only weeks that exist in that year), `YYYY-MM`, `YYYY-Qn`, `YYYY`; anything else gives null.
  - `periodOf(kind: PeriodKind, day: string): Period`, `shiftPeriod(p: Period, n: number): Period`
  - `weeksOf(p: Period): Period[]` (ISO weeks overlapping p), `monthsOf(p: Period): Period[]` (months inside a quarter or year)
  - Labels: week `Week 50 · 7–13 Dec 2026` (or `Week 1 · 29 Dec 2025 – 4 Jan 2026` across months/years), month `December 2026`, quarter `Q4 2026`, year `2026`
  - `reviewPath(key: string): string` → `reviews/${key}.md`
  - `REVIEW_TEXT: Record<PeriodKind, { key: string; label: string }[]>`: week `wentWell`/Co se povedlo, `hard`/Co bylo těžké, `grateful`/Za co jsem vděčný; month `highlights`/Highlights, `lessons`/Lekce; quarter and year `wins`/Wins, `lessons`/Lessons
  - `REVIEW_CHECKLIST: Record<PeriodKind, string>`: the checklist label per kind, from Global Constraints
  - `FOCUS_KEYS: ItemKeys = { item: 'focus', done: 'focusDone' }`
  - `reviewWritten(fields: Record<string, unknown> | null): boolean`: true when any text field is non-blank or any focus item exists
  - `createReviewService(store, now?)` → `{ get(key): Promise<{ fields; body } | null>; update(key, change): Promise<void> }`, with type `review`
  - `useReview(key: string): Record<string, unknown> | null` (index read by `reviewPath`), `useReviews(): ReviewService`

- [ ] **Step 1: Write the failing tests**

```ts
// period.test.ts
test('periodOf week: 2026-12-31 and 2027-01-01 are 2026-W53; 2024-12-30 is 2025-W01', () => {
  expect(periodOf('week', '2026-12-31').key).toBe('2026-W53');
  expect(periodOf('week', '2027-01-01').key).toBe('2026-W53');
  expect(periodOf('week', '2024-12-30').key).toBe('2025-W01');
});
test('parsePeriod round-trips every kind and rejects junk', () => {
  for (const k of ['2026-W50', '2026-12', '2026-Q4', '2026']) expect(parsePeriod(k)?.key).toBe(k);
  for (const k of ['2026-W54', '2025-W53', '2026-13', '2026-Q5', 'x']) expect(parsePeriod(k)).toBeNull(); // 2025 has 52 weeks
});
test('days: a week has 7, Feb 2028 has 29, Q4 2026 runs 2026-10-01..2026-12-31', () => {});
test('labels', () => {
  expect(parsePeriod('2026-W50')!.label).toBe('Week 50 · 7–13 Dec 2026');
  expect(parsePeriod('2026-12')!.label).toBe('December 2026');
  expect(parsePeriod('2026-Q4')!.label).toBe('Q4 2026');
});
test('shiftPeriod crosses years: 2026-W53 +1 is 2027-W01; 2026-01 -1 is 2025-12', () => {});
test('weeksOf(2026-12) starts with 2026-W49 and ends with 2026-W53; monthsOf(2026-Q4) is 10, 11, 12', () => {});
// reviews.test.ts — Review Focus 2
test('reviews/2026-W50.md is a fixed path; reviews/notes.md is not', () => {});
test('nothing is written until a field is set; the first update creates reviews/2026-W50.md with type review', async () => {});
test('text on one device and a ticked focus item on the other merge into one file', () => {
  // base: {} ; local: wentWell 'x' ; remote: focus-<k> 'Run', focusDone-<k> true → mergeNote keeps all three
});
test('reviewWritten: false for {} and blank text, true for text or a focus item', () => {});
```

- [ ] **Step 2: Run `npx jest tests/reviews`.** Expected: FAIL (modules missing).
- [ ] **Step 3: Implement.** Compute the ISO week-year from the Thursday of the day's week. `reviews.ts` mirrors `src/days/days.ts`. Add `/^reviews\/(\d{4}-W\d{2}|\d{4}-\d{2}|\d{4}-Q[1-4]|\d{4})\.md$/i` to `FIXED`.
- [ ] **Step 4: Run `npx jest tests/reviews tests/model`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(reviews): periods and review files`

---

### Task 2: Goals as records

**Files:**
- Create: `src/goals/goal.ts`
- Modify: `src/records/records.ts` (`RecordFolder` gains `'goals'`), `src/records/recordHref.ts` (`goals` → `/goal/<id>`)
- Test: `tests/goals/goal.test.ts`

**Interfaces:**
- Consumes: `IndexEntry`, `RecordFields`, `withValue`, `keyedItems`, `ItemKeys`, `ListItem`, `Period` (Task 1).
- Produces:
  - `type GoalStatus = 'active' | 'done' | 'dropped'`
  - `interface Goal { id; name; area?; year: number; quarter?: string; status: GoalStatus; deadline?; why?; measure?; keyResults: ListItem[]; progress?: number; achieved?: string }`. A missing `quarter` means the whole year; a missing `year` reads as the year of `created`.
  - `KR_KEYS: ItemKeys = { item: 'kr', done: 'krDone' }`
  - `toGoal(e: IndexEntry): Goal`
  - `goalProgress(g: Goal): number`: ticked key results ÷ all × 100, rounded; with no key results, `progress` clamped to 0–100, or 0
  - `withGoalStatus(fields: RecordFields, status: GoalStatus, today: string): RecordFields`: `done` sets `achieved` to today if it's empty; any other status removes `achieved`
  - `goalsOfYear(goals: Goal[], year: number, area?: string): Goal[]`: whole-year goals first, then Q1–Q4, each by name
  - `goalsInPeriod(goals: Goal[], p: Period): Goal[]`: goals of p's year, and for a quarter only that quarter plus whole-year goals; dropped goals are left out

- [ ] **Step 1: Write the failing tests**

```ts
test('toGoal reads fields; no year → year of created; no status → active', () => {});
test('goalProgress: 2 of 3 key results → 67; none → progress 40 → 40; none and no progress → 0; 140 → 100', () => {});
test('deleting every key result falls back to progress (Review Focus 5)', () => {});
test('ticking different key results on two devices merges (mergeNote on kr-/krDone- fields)', () => {});
test('withGoalStatus done sets achieved once; active removes it', () => {});
test('goalsOfYear orders whole year, Q1..Q4, by name, and filters by area', () => {});
test('goalsInPeriod(2026-Q4) has the 2026 whole-year goals and 2026-Q4 ones, not Q3 or dropped', () => {});
test('recordHref of a goals/ entry is /goal/<id>', () => {});
```

- [ ] **Step 2: Run `npx jest tests/goals`.** Expected: FAIL.
- [ ] **Step 3: Implement `goal.ts` and the two one-line changes.**
- [ ] **Step 4: Run `npx jest tests/goals tests/records`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(goals): goals as records with key results`

---

### Task 3: Area numbers (pure)

**Files:**
- Create: `src/areas/areaStats.ts`
- Modify: `src/projects/project.ts` (add `withProjectStatus`), `src/projects/ProjectScreen.tsx:~156` (use it)
- Test: `tests/areas/areaStats.test.ts`, `tests/projects/project.test.ts` (add one test)

**Interfaces:**
- Consumes: `DayFields`, `dayStarted`, `dayScore`, `Task`, `isOverdue`, `listGroup`, `Project`, `Goal`, `goalsOfYear`, `CalEvent`, `eventDays`, `JournalQuestion`.
- Produces:
  - `dayStreak(byKey: Map<string, DayFields>, today: string): number`: consecutive started days counting back from today, or from yesterday when today hasn't started; 0 when neither has
  - `journalAnswered(fields: DayFields | null, questions: JournalQuestion[]): number`: questions with a non-blank `journal-<id>` answer
  - `areaCounts(area: string, tasks: Task[], projects: Project[], goals: Goal[], now: Date): { goals: number; openTasks: number; overdue: number; projects: number }`. Goals are active goals of `now`'s year in the area, projects are active ones, and conflict copies are already left out by the caller.
  - `upcomingEvents(events: CalEvent[], today: string, days: number, keep: (e: CalEvent) => boolean): CalEvent[]`: events touching `today .. today + days − 1`, sorted by start
  - `withProjectStatus(fields: RecordFields, status: ProjectStatus, today: string): RecordFields`: `done` sets `finished: today` if it's empty, any other status removes `finished`. The quarter and year reviews count projects finished by this date. Projects finished before this change have no `finished` field and aren't counted.

- [ ] **Step 1: Write the failing tests**

```ts
test('dayStreak counts back from today when today started', () => {});
test('dayStreak counts from yesterday when today has not started (Review Focus 4)', () => {});
test('a missing or unstarted day ends the streak; a day with only verse is not started', () => {});
test('journalAnswered ignores blank answers and answers to removed questions', () => {});
test('areaCounts counts only that area; done tasks and on-hold projects are left out; overdue ⊂ open', () => {});
test('upcomingEvents keeps a multi-day event that started yesterday and drops one in 8 days', () => {});
test('withProjectStatus done sets finished once; reopening removes it', () => {});
```

- [ ] **Step 2: Run `npx jest tests/areas tests/projects`.** Expected: FAIL.
- [ ] **Step 3: Implement; in `ProjectScreen` the status picker writes through `withProjectStatus(f, s, dayKey(new Date()))`.**
- [ ] **Step 4: Run the same command.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(areas): streak, journal and area counts; projects remember when they finished`

---

### Task 4: Open Tasks, Projects and Calendar filtered to an area

**Files:**
- Modify: `app/tasks.tsx`, `app/projects.tsx`, `app/(tabs)/calendar.tsx` (read `area` from `useLocalSearchParams`); `src/tasks/TasksScreen.tsx`, `src/projects/ProjectsScreen.tsx`, `src/calendar/CalendarScreen.tsx` (new prop `initialArea?: string` used as the area filter's start value)
- Test: `tests/tasks/tasksScreen.test.tsx`, `tests/projects/projectsScreen.test.tsx`, `tests/calendar/month.test.tsx` (add one test each)

**Interfaces:**
- Produces: `/tasks?area=personal`, `/projects?area=work`, `/calendar?area=personal` open with that area chip selected. A value not in `AREAS` is ignored, and the chip can still be cleared.

- [ ] **Step 1: Write the failing tests:** `'opens with the Personal chip selected when initialArea is personal'` on each screen (assert the chip's `selected` state and that a Work task, project or event isn't shown), plus `'an unknown initialArea shows All'`.
- [ ] **Step 2: Run the three test files.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: open Tasks, Projects and Calendar filtered to an area`

---

### Task 5: Goals list and New goal

**Files:**
- Create: `src/goals/GoalsScreen.tsx`, `app/goals.tsx`
- Modify: `src/home/HomeCards.tsx` (`OngoingCard`'s Goals row opens `/goals`; its line counts `goalsOfYear(...).filter(active)`)
- Test: `tests/goals/goalsScreen.test.tsx`

**Interfaces:**
- Consumes: `toGoal`, `goalsOfYear`, `goalProgress` (Task 2), `useRecordList('goals')`, `useRecords().create`, `AreaPicture`, `Chip`, `Button`, `ProgressRing` or a bar.
- Produces:
  - `GoalsScreen({ initialArea?, onOpenGoal })` and the route `/goals?area=<id>`.
  - Year switcher `‹ 2026 ›`, defaulting to this year. Area chips All / Personal / Work / God. Sections **Whole year**, **Q1**…**Q4**; an empty section is hidden.
  - A card per goal: area picture, name, status (done shows "Done", dropped shows "Dropped"), deadline, progress %.
  - **New goal**: a name box plus area chips (preselected from the filter), then Create. It makes `goals/<slug>.md` with `{ name, area, year, status: 'active' }` and opens `/goal/<id>`.
  - Header line `N active · N done in 2026`.

- [ ] **Step 1: Write the failing tests:**

```tsx
test('groups by Whole year and quarters, hides empty quarters', () => {});
test('the year switcher shows 2025 goals and hides 2026 ones', () => {});
test('area chip Work hides a Personal goal', () => {});
test('New goal creates a goal with the chosen area and this year, then opens it', async () => {});
test('Home Ongoing: Goals row says "2 active in 2026" and opens /goals', () => {});
```

- [ ] **Step 2: Run `npx jest tests/goals tests/home`.** Expected: FAIL.
- [ ] **Step 3: Implement.** Ruling for the owner's review: spec 8.15 says "New goal from the list, Home and Personal". Home has no room for a dialog, so Home's Goals row opens the list, where New goal is one tap away. Personal gets its own New goal button (Task 10).
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(goals): goals list by year and quarter, New goal`

---

### Task 6: Goal screen

**Files:**
- Create: `src/goals/GoalScreen.tsx`, `app/goal/[id].tsx`
- Test: `tests/goals/goalScreen.test.tsx`

**Interfaces:**
- Consumes: `useRecordById`, `useRecordWriter(id)` (debounced field writes, flushed on page hide), `KR_KEYS` with `addItem`/`tickItem`/`renameItem`/`removeItem`, `withGoalStatus`, `goalProgress`, `DateTimeField` (date only), `PendingRemove` (Undo), `MissingRecord`, `confirm`, `toTask`, `toProject`, `listGroup`.
- Produces: the screen in spec order:
  - name; area chips; year `‹ ›`; quarter chips **Whole year / Q1 / Q2 / Q3 / Q4**; status chips **Active / Done / Dropped**; deadline; **Why**; **Measure**.
  - **Key results:** add, tick, rename, remove with Undo. When there are none, a **Progress** row of 11 segments (0, 10 … 100 %): tap a segment to set `progress`. This stands in for the slider, because React Native has no built-in slider and the plan adds no dependency.
  - The achieved date, shown and editable when done.
  - **Context:** the area's open tasks due this year and its active projects, each opening its screen.
  - **Delete goal** with the confirmation "Delete <name>?".

- [ ] **Step 1: Write the failing tests:**

```tsx
test('ticking a key result updates the progress shown', () => {});
test('with no key results, tapping the 60 % segment writes progress 60', async () => {});
test('status Done writes achieved = today and shows it; Active removes it', async () => {});
test('quarter Q4 writes quarter 2026-Q4; Whole year removes the field', async () => {});
test('removing a key result can be undone within the toast', async () => {});
test('a missing goal shows the MissingRecord message', () => {});
```

- [ ] **Step 2: Run `npx jest tests/goals/goalScreen.test.tsx`.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run it.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(goals): goal screen with key results or progress`

---

### Task 7: Review screen: week

**Files:**
- Create: `src/reviews/ReviewScreen.tsx` (header with `‹ label ›`, the text fields, the checklist, and the kind-specific body), `src/reviews/WeekBody.tsx`, `app/review/[period].tsx`
- Modify: `src/home/CalendarCard.tsx:~96` (a week number opens `/review/<periodOf('week', firstDayOfRow).key>`)
- Test: `tests/reviews/weekReview.test.tsx`

**Interfaces:**
- Consumes: `parsePeriod`, `shiftPeriod`, `REVIEW_TEXT`, `REVIEW_CHECKLIST`, `FOCUS_KEYS`, `useReview`, `useReviews().update` (Task 1), `daysByKey`, `periodPercent`, `dayScore`, `isDone`, `activeHabits`, `useMonthEvents`, `monthsCovering`, `toTask`, `HabitRing`.
- Produces:
  - `/review/<key>`; an invalid key shows `Not a review period` with a back button.
  - Text boxes save as you type, flushed on page hide like the day file's text fields.
  - **WeekBody:**
    - a habits × 7 days grid: a tick when done, an empty circle when not, `–` when the day has no file or hasn't started;
    - an overview ring with `periodPercent` (or `–`);
    - **Tasks**: due this week (open), then done this week (by `completed`);
    - **Events**: the week's events by day. When not live, the events status line is shown, as on the Calendar.

- [ ] **Step 1: Write the failing tests:**

```tsx
test('3 started days and 4 missing: the missing columns show – and the ring shows the average of the 3 (Review Focus 3)', () => {});
test('typing in Co se povedlo writes wentWell to reviews/2026-W50.md; opening alone writes nothing', async () => {});
test('Fokus na příští týden: add and tick an item', async () => {});
test('‹ and › move to 2026-W49 and 2026-W51', () => {});
test('tasks due this week and done this week are listed; a task done last week is not', () => {});
test('/review/2026-W99 says Not a review period', () => {});
test('Home calendar: tapping week 50 opens /review/2026-W50', () => {});
```

- [ ] **Step 2: Run `npx jest tests/reviews tests/home`.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(reviews): week review`

---

### Task 8: Review screen: month, quarter and year

**Files:**
- Create: `src/reviews/MonthBody.tsx`, `src/reviews/LongBody.tsx` (quarter and year)
- Modify: `src/reviews/ReviewScreen.tsx` (choose the body by kind), `src/home/CalendarCard.tsx:~77` (the month name opens `/review/YYYY-MM`)
- Test: `tests/reviews/longReviews.test.tsx`

**Interfaces:**
- Consumes: Task 1, Task 2 (`goalsInPeriod`, `goalProgress`), Task 3 (`finished`), `monthGrid`, `periodPercent`, `useMonthEvents`.
- Produces:
  - **MonthBody:** a habit calendar (the month grid with a small `HabitRing` per started day and `–` for the rest), the overview %, **Weeks** (each overlapping ISO week with its % and "review written" when `reviewWritten`, opening that week), and **Tasks** (done this month, open ones due this month).
  - **LongBody:** habits by month as bars (`periodPercent` per month; a month with no started day shows an empty bar labelled `–`).
    - **In numbers**: day files (started days), habit %, tasks done (`completed` in the period), projects finished (`finished` in the period), events (shows `–` until all its months have loaded or while not live), goals achieved (`achieved` in the period).
    - **Goals**: `goalsInPeriod` with progress, each opening its goal.
  - The quarter and year text fields and **Fokus** come from `ReviewScreen`.

- [ ] **Step 1: Write the failing tests:**

```tsx
test('month: a day with no file shows –; weeks list marks the written week', () => {});
test('month: Highlights and Cíle na další měsíc save to reviews/2026-12.md', async () => {});
test('quarter: In numbers counts tasks completed and projects finished inside Q4 only', () => {});
test('year: events show – while a month is still loading', () => {});
test('quarter: Goals lists the whole-year and Q4 goals, not Q3', () => {});
test('Home calendar: tapping the month name opens /review/2026-12', () => {});
```

- [ ] **Step 2: Run `npx jest tests/reviews tests/home`.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(reviews): month, quarter and year reviews`

---

### Task 9: Journal archive

**Files:**
- Create: `src/areas/JournalScreen.tsx`, `app/journal.tsx`
- Test: `tests/areas/journal.test.tsx`

**Interfaces:**
- Consumes: `daysByKey`, `dayScore`, `dayStarted`, `journalAnswered` (Task 3), `periodOf`, `shiftPeriod`, `reviewWritten`, `useReview` (Task 1), `HabitRing`.
- Produces: `/journal` with:
  - buttons **Today** (`/day/<today>`), **This week**, **This month** (their reviews);
  - **Days**: the last 10 started days, each with its ring, the first 60 characters of `verse`, and `n/7 · n/6 journal` (habits done/total, `journalAnswered`/questions). Each opens `/day/<key>`. **Show all** lists every started day, newest first.
  - **Weeks**: the last 8, each with a habit bar (`periodPercent`) and `review written` when written. Each opens the week's review.
  - **Months**: the last 6, the same way. (The spec doesn't give a number for months; 6 is the builder's call.)

- [ ] **Step 1: Write the failing tests:**

```tsx
test('Days lists only started days, newest first, 10 until Show all', () => {});
test('a day line shows "5/7 · 2/6 journal" and the verse cut to 60 characters', () => {});
test('Weeks marks review written only for weeks whose file has text', () => {});
test('Today opens /day/<today>; This week opens /review/<this week>', () => {});
```

- [ ] **Step 2: Run `npx jest tests/areas/journal.test.tsx`.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run it.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(areas): journal archive`

---

### Task 10: Personal

**Files:**
- Create: `src/areas/PersonalScreen.tsx`, `app/personal.tsx`
- Test: `tests/areas/personal.test.tsx`

**Interfaces:**
- Consumes: `areaCounts`, `dayStreak`, `upcomingEvents` (Task 3), `goalsOfYear`, `goalProgress` (Task 2), `periodOf` (Task 1), `listGroup`, `periodPercent`, `areaOfCalendar`, `useMonthEvents`, `TaskRow`, `HabitRing`, `Card`.
- Produces: `/personal`, in spec 8.8's order:
  - header `N goals · N open tasks · N projects`;
  - tiles **Open tasks**, **Overdue**, **Goals 2026**, **Day streak**;
  - quick links **This week**, **This month**, **This quarter**, opening `/review/<key>`;
  - part tiles **Tasks** (`/tasks?area=personal`), **Projects** (`/projects?area=personal`), **Goals** (`/goals?area=personal`), **Journal** (`/journal`), **Habits** (`/habits`), **Calendar** (`/calendar?area=personal`);
  - cards:
    - **Goals 2026**: up to 5 active, with progress, plus a **New goal** button that creates a goal with area `personal` and opens it;
    - **Journal**: streak, habit % for the last 30 days, and 7-day rings;
    - **Tasks**: Overdue, Today, Next 7 days, using `listGroup` on area personal;
    - **Next 7 days**: events of calendars set to Personal, and the events status line when not live;
    - **Projects**: active personal projects with progress.

  Cards fold on the phone (`foldKey` `personal.*`).

- [ ] **Step 1: Write the failing tests:**

```tsx
test('header and tiles count only Personal (a Work task is not counted)', () => {});
test('Day streak tile shows 3 for three started days ending yesterday', () => {});
test('Journal card: 30-day % leaves out days with no file', () => {}); // Review Focus 3
test('quick link This quarter opens /review/2026-Q4; part tile Tasks opens /tasks?area=personal', () => {});
test('New goal on the Goals card creates a Personal goal and opens it', async () => {});
test('Next 7 days shows a Personal-calendar event and not a Work one', () => {});
```

- [ ] **Step 2: Run `npx jest tests/areas/personal.test.tsx`.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run it.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(areas): Personal hub`

---

### Task 11: Work, the Areas tab and Home's area cards

**Files:**
- Create: `src/areas/WorkScreen.tsx`, `app/work.tsx`
- Modify: `app/(tabs)/areas.tsx` (replace `ComingLater`), `src/home/HomeCards.tsx` (`AreasSection`: Personal → `/personal`, Work → `/work`, God → `later('God', 6)`; export `AREA_HREF` for the tab)
- Test: `tests/areas/work.test.tsx`, `tests/home/homeCards.test.tsx` (add one test)

**Interfaces:**
- Consumes: `areaCounts`, `upcomingEvents`, `projectProgress`, `listGroup`, `TaskRow` (its tick completes the task as on the Tasks screen), `AreasSection`.
- Produces:
  - `/work`:
    - tiles **Projects**, **Open tasks**, **Overdue** (area work);
    - **Projects**: active Work projects with due date and progress;
    - **Tasks**: open Work tasks grouped Overdue / Today / This week / Later / No date, with a tick;
    - **Next 7 days**: Work-calendar events.

    No offers, orders or contacts.
  - The Areas tab, titled `Areas`: the three area rows from `AreasSection`, each opening its href.

- [ ] **Step 1: Write the failing tests:**

```tsx
test('Work counts and lists only Work projects and tasks', () => {});
test('ticking a task on Work marks it done', async () => {});
test('Areas tab: Personal opens /personal, Work opens /work, God opens the stage 6 page', () => {});
test('Home Areas: Personal card opens /personal', () => {});
```

- [ ] **Step 2: Run `npx jest tests/areas tests/home`.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the full suite `npx jest`.** Expected: PASS. ("3000 records load" in `tests/data/fileIndex.test.tsx` can be slow when run with everything; rerun it alone.)
- [ ] **Step 5: Commit** `feat(areas): Work hub, Areas tab, Home area links`

---

### Task 12: Stage 4 check document

**Files:**
- Create: `docs/superpowers/2026-12-13-stage-4-check.md`

- [ ] **Step 1: Write the owner's device check** in the style of `docs/superpowers/2026-12-08-stage-3-check.md`. These are numbered steps on the PC and the iPhone:
  - open Areas → Personal → Work;
  - create a goal with two key results, then tick one on the iPhone and the other on the PC and sync both: both stay ticked;
  - write the week review on the PC and tick a focus item on the iPhone: one file, both kept;
  - tap a week number and the month name on Home;
  - quarter and year reviews: the numbers look right;
  - the journal archive's Days and Weeks;
  - Tasks, Projects and Calendar opened from Personal show Personal only.

  End with the test count from the last `npx jest`.
- [ ] **Step 2: Commit** `docs: stage 4 check`
