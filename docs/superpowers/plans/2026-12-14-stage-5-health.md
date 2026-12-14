# Stage 5 — Health and fitness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Health & Fitness hub, routines (list and routine screen) and the workout timer, with the Today card's routine picker, so a workout can be planned, done with the timer and counted, on the PC and the iPhone.

**Architecture:** A routine is a record like a goal: one file in `routines/` with a ULID `id`, written through the record service. Its exercises are keyed fields (`exercise-<key>`, one object each) so two devices editing different exercises merge (spec 5.3). A workout is a **task** with a `routine` field (spec 8.1, 8.12); the session result is written onto that task when the timer finishes and the day's Work out habit is ticked. The running session is a pure state machine (`src/fitness/session.ts`, timestamps only) kept on the device like the focus timer, so leaving the screen or reloading keeps it. All counts (streak, week vs goal, 7-day averages, 14-day bars, times done, best rounds) are pure functions; screens only read the index and render.

**Tech Stack:** Expo SDK 58, Expo Router, React Native Web, TypeScript, Jest (jest-expo, RNTL v14). New: `expo-keep-awake` and `expo-haptics` (both in Expo Go), added with `npx expo install`; check `https://docs.expo.dev/versions/v58.0.0/sdk/keep-awake/` and `/sdk/haptics/` before use.

**Spec:** `docs/superpowers/specs/2026-12-08-kompas-life-screens-design.md`: 5.1 (`routines/`), 5.3 (merge), 8.0 and 8.18 (weekly goal, training words), 8.1 (Day `routine`, `weight`, `sleep`, `steps`; Task `routine` and session result), 8.3 item 4 (Work out card), 8.11 (hub), 8.12 (routines, timer, media), 8.17 (Health & Fitness: the hub plus Sections), 9, 10 (stage 5). Inventory: `docs/superpowers/specs/2026-12-08-collections-inventory.md` §4. Reference implementation: `C:\OTHER\claude project obsidian_glass\public\js\views\fitness.js` and `workout.js` (read only).

## Global Constraints

- Branch `stage-5` off `main`. Push, merge and deploy only with the owner's go-ahead each time.
- **Media is a web link for now** (owner, 2026-12-14): each exercise has an optional `media` https URL to a GIF, image or short video (`.mp4`, `.webm`, `.mov` play as muted looping video; anything else shows as an image). The OneDrive upload of spec 8.13 is a later step; no `files/` folder, no binary upload in this stage.
- No `workouts/` files: a session's result lives on its workout task, as spec 8.1 and 8.12 say (ruling: 5.1's `workouts/` folder is left unused).
- Routine fields: `name`, `type`, `length`, `difficulty`, `equipment`, `format` (`sets` | `amrap`), `timeCap` (minutes 5–60, default 20). Exercise: `name`, `sets` (1–20), `reps` ("12", or a time like "45 s" / "1 min"), `rest` (seconds, default 60), `note`, `media`, `pos` (order).
- Estimated minutes = round(Σ sets × ((time in seconds, else 40) + rest) / 60), as in obsidian_glass.
- A day with no file, or not started (`dayStarted`), shows "–" and is left out of every average (spec 8.1).
- Streak counts days with the `workout` habit ticked and may start yesterday (spec 8.11).
- Training words default: `gym, workout, běh, plavání, jóga` (spec 8.11), editable in Settings; matching is case-insensitive on event titles.
- The workout timer: beeps (Web Audio on web), vibration where `navigator.vibrate` exists (iPhone Safari has none: skip silently), screen kept on (`navigator.wakeLock` on web, `expo-keep-awake` on the phone). Haptics on the phone with `expo-haptics`.
- Interface English; single quotes, print width 140 (`npx prettier --single-quote --print-width 140 --write <files>` only on files you change). `npx tsc --noEmit`, `npx expo lint` and `npx jest` clean before a task is done.
- Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Never write test data into the owner's web app (it syncs to their OneDrive); browser checks only look.

## Review Focus

1. **A reload in the middle of a rest:** the rest countdown continues from the right second, not from the start, and the set count is unchanged (Task 4 test with injected times; Task 5 test restoring from storage).
2. **Finishing twice:** a second tap on Finish, or a reload right after Finish, never writes the result twice or makes a second workout task (Task 5 test, the session is cleared before writing, as the focus timer does).
3. **Starting a routine with no workout task that day:** Finish creates one for today, done, with the routine and result; with a planned workout task for today on that routine, Finish fills that one instead (Task 5 test).
4. **Days with no file in the averages:** Weight on 4 of the last 7 days averages those 4; "change from last week" is "–" when the week before has no value (Task 2 test).
5. **Two devices editing one routine:** the PC renames exercise A while the iPhone adds exercise B; after sync both are there, no conflict copy (Task 1 test through `mergeNote`).

---

### Task 1: Routine records

**Files:**
- Create: `src/fitness/routine.ts`
- Modify: `src/records/records.ts` (`RecordFolder` adds `'routines'`)
- Test: `tests/fitness/routine.test.ts`

**Interfaces:**
- Produces:
  - `interface Exercise { key: string; name: string; sets: number; reps: string; rest: number; note: string; media: string; pos: number }`
  - `interface Routine { id: string; name: string; type: string; length: string; difficulty: string; equipment: string; format: 'sets' | 'amrap'; timeCap: number; exercises: Exercise[] }`
  - `toRoutine(e: IndexEntry): Routine` (exercises sorted by `pos`, sets clamped 1–20, `timeCap` clamped 5–60, default 20, `format` `amrap` when the field or `type` says AMRAP)
  - `secondsOf(text: string): number | null` ("45 s" → 45, "1 min" → 60, "1:30" → 90, "12" → null)
  - `estimateMinutes(exercises: Exercise[]): number`
  - `withExercise(fields, ex: Omit<Exercise, 'key'>, key?): RecordFields`, `editExercise(fields, key, change: Partial<Exercise>)`, `removeExercise(fields, key)`, `moveExercise(fields, key, dir: -1 | 1)` (swaps `pos` with its neighbour)
  - `mediaKind(url: string): 'video' | 'image' | null` (null for anything not https)

- [ ] **Step 1: Write the failing tests:** `toRoutine` reads every field and clamps; `secondsOf` cases above; `estimateMinutes` for 3×12 reps rest 60 plus 2×"45 s" rest 30 = round((3×100 + 2×75)/60) = 8; add, edit, move and remove keep other exercises; two versions (A renamed / B added) from one base merge with `mergeNote` into a file holding both.
- [ ] **Step 2: Run `npx jest tests/fitness/routine` — expect FAIL (module missing).**
- [ ] **Step 3: Implement `src/fitness/routine.ts`; add `'routines'` to `RecordFolder`.**
- [ ] **Step 4: Run the tests — expect PASS; tsc and lint clean.**
- [ ] **Step 5: Commit `feat(fitness): routine records with merge-safe exercises`.**

### Task 2: Fitness numbers

**Files:**
- Create: `src/fitness/fitnessStats.ts`
- Modify: `src/settings/sharedSettings.ts` (`trainingWords: string[]`, default above, read like the other fields)
- Test: `tests/fitness/fitnessStats.test.ts`

**Interfaces:**
- Consumes: `daysByKey`, `isDone`, `dayStarted`, `addDays`, `dayKey`, `upcomingEvents` (`src/areas/areaStats.ts`), `Task`.
- Produces:
  - `workoutStats(byKey: Map<string, DayFields>, today: string): { week: number; month: number; d30: number; streak: number }` (week from Monday)
  - `metricSummary(byKey, field: 'weight' | 'sleep' | 'steps', today): { latest: number | null; avg7: number | null; change: number | null; bars: (number | null)[] }` (`bars` is the last 14 days oldest first; `change` = avg of the last 7 days minus avg of the 7 before, null when either has no value)
  - `workoutTasks(tasks: Task[], routineId?: string): Task[]` (tasks with a `routine`, newest first)
  - `routineUse(tasks: Task[], routineId: string): { timesDone: number; bestRounds: number | null; last8: Task[] }` (done tasks only)
  - `recentWorkouts(byKey, tasks, today, n = 8): { day: string; routine?: string; notes?: string }[]` (days with the habit ticked or a done workout task)
  - `isTraining(title: string, words: string[]): boolean`

- [ ] **Step 1: Write the failing tests**, including Review Focus 4, a streak at 08:00 before today is ticked, a week that starts on Monday 14 Dec 2026, `isTraining('Plavání s dětmi', defaults)` true and `'Porada'` false.
- [ ] **Step 2: Run — expect FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run — expect PASS.**
- [ ] **Step 5: Commit `feat(fitness): workout streak, metric summaries and routine use`.**

### Task 3: Planning a workout from Today

**Files:**
- Create: `src/fitness/workoutTask.ts`
- Modify: `src/today/cards.tsx` (`WorkoutCard` gets the routine picker), `src/tasks/task.ts` (`Task` reads `routine`, `minutes`, `rounds`, `setsLog`)
- Test: `tests/fitness/workoutTask.test.ts`, `tests/today/workoutCard.test.tsx`

**Interfaces:**
- Produces:
  - `planWorkout(records: RecordService, all: Task[], day: string, routine: Routine, time?: string): Promise<string>`: moves the open workout task already planned on `day` (any routine) to this routine and time, else creates one: `title` = routine name, `area` personal, `routine` id, `planned` `day` or `day time`, `duration` = the nearest of `DURATIONS` ≥ `estimateMinutes`. Also writes the day field `routine` (spec 8.1). Returns the task id.
  - `workoutOn(all: Task[], day: string): Task | undefined`
- UI: under the Work out tick, a "Routine" row: the chosen routine's name and time, or "Choose routine". Pressing opens a sheet listing routines (name · type · est. min) with an optional time field (HH:mm), and "Start now" for today, which opens the session (Task 6).

- [ ] **Step 1: Failing tests:** create on an empty day; move when one exists (one task, not two); duration 45 for an estimate of 38; the card shows "Choose routine", then the routine name after picking.
- [ ] **Step 2: Run — FAIL. Step 3: implement. Step 4: PASS.**
- [ ] **Step 5: Commit `feat(today): choose a workout routine for the day`.**

### Task 4: The session state machine

**Files:**
- Create: `src/fitness/session.ts`
- Test: `tests/fitness/session.test.ts`

**Interfaces:**
- Produces (every function pure, `now` in ms passed in):
  - `type Session = SetsSession | AmrapSession`, with `routineId`, `name`, `taskId?`, `day`, `started`, `paused?: number` (when paused), `pausedFor` (ms)
  - Sets: `{ mode: 'sets'; plan: { name; sets; reps; target: number | null; rest; note; media }[]; ex: number; log: string[][]; phase: 'ready' | 'set' | 'rest' | 'finished'; at: number; restFor: number }`
  - AMRAP: `{ mode: 'amrap'; plan; capMs: number; rounds: number; ticks: boolean[]; phase: 'ready' | 'running' | 'finished'; at: number }`
  - `startSession(routine: Routine, day: string, now: number, taskId?: string): Session`
  - `startSet`, `doneSet(s, now, what?: string)`, `addRest(s, 15, now)`, `skipRest`, `skipSet`, `pauseSession`, `resumeSession`, `tickExercise(s, i)`, `addRound(s, now)`, `finish(s, now)`
  - `restLeft(s, now): number`, `setElapsed(s, now)`, `amrapLeft(s, now)` (seconds; paused time excluded)
  - `result(s: Session, now): { minutes: number; setsLog?: string[]; done?: number; rounds?: number }`
- Progression as obsidian_glass `advance()`: after a set, rest if `rest` > 0, then the next set of the same exercise, then the next unfinished exercise, then `finished`. AMRAP finishes when the cap runs out (checked by `amrapLeft` ≤ 0 → `finish`).

- [ ] **Step 1: Failing tests:** a 2-exercise plan walks set → rest → set → next exercise → finished; `restLeft` at now+20 s of a 60 s rest is 40, +15 makes 55; pause for 30 s does not shorten the rest; skipSet logs "skipped"; AMRAP rounds count and finish at the cap; `result` minutes exclude paused time.
- [ ] **Step 2: FAIL. Step 3: implement. Step 4: PASS.**
- [ ] **Step 5: Commit `feat(fitness): workout session state machine`.**

### Task 5: Keeping and saving the session

**Files:**
- Create: `src/fitness/SessionProvider.tsx`, `src/fitness/cues.ts`, `src/fitness/cues.native.ts`
- Modify: `app/_layout.tsx` (wrap in `SessionProvider` beside `FocusProvider`), `package.json` (`npx expo install expo-keep-awake expo-haptics`)
- Test: `tests/fitness/sessionProvider.test.tsx`

**Interfaces:**
- Consumes: `deviceStorage` (key `kompas.workout`), `useRecords`, `useDayWriter`/day service, `habitKey`, `withStatus`, `workoutOn`.
- Produces: `useSession(): { session: Session | null; now: number; start(routine, day, taskId?); act(fn: (s, now) => Session); finish(): Promise<void>; stop(): void }`. A 1 s tick drives `now` while a session runs; phase ends (rest over, set target reached, AMRAP cap) beep once, the last 3 s of a rest beep short.
- `finish()`: clears the stored session first, then writes onto the workout task (`workoutOn` that day with this routine, else a new task as in `planWorkout`): `minutes`, `setsLog` or `rounds`/`done`, `status` done; then ticks `habit-workout` on that day.
- `cues.ts` (web): `beep(n)`, `buzz(n)` (navigator.vibrate if present), `keepAwake(on)` (wakeLock); `cues.native.ts`: `expo-haptics` and `expo-keep-awake`, `beep` is a haptic.

- [ ] **Step 1: Failing tests:** Review Focus 1 (restore from storage mid-rest), 2 (finish twice writes once), 3 (with and without a planned task); the habit is ticked on the session's day, not today, when a session started before midnight finishes after it.
- [ ] **Step 2: FAIL. Step 3: implement. Step 4: PASS.**
- [ ] **Step 5: Commit `feat(fitness): the running workout survives a reload and saves once`.**

### Task 6: The timer screen

**Files:**
- Create: `app/workout.tsx`, `src/fitness/SessionScreen.tsx`, `src/fitness/SessionPill.tsx`, `src/fitness/ExerciseMedia.tsx`
- Modify: `app/_layout.tsx` (show `SessionPill` like `FocusPill`)
- Test: `tests/fitness/sessionScreen.test.tsx`

**Interfaces:**
- Sets mode: exercise name, "Set n of m", target ("12 reps" / "0:45"), media, the clock (set time, or the rest countdown in large type), one main button (Start set / Done set / Skip rest), `+15 s` during rest, Pause/Resume, Skip set, Stop (confirm), progress bar of sets done. Finished: summary (minutes, sets) and Finish.
- AMRAP mode: the countdown, Rounds count with "+ Round", the exercise list with ticks, Pause, Stop, Finish.
- `ExerciseMedia({ url })`: `<video autoPlay muted loop playsInline>` on web for `mediaKind` video, `Image` for image, nothing otherwise; accessibility label "How to do it".
- `SessionPill`: shown on every other screen while a session runs: routine name and the current clock; tap opens `/workout`.
- Main button at least 56 pt tall, numbers in tabular figures, every control labelled for VoiceOver.

- [ ] **Step 1: Failing tests:** Start set → Done set shows the rest countdown; +15 s adds; Stop asks first; the pill appears on another screen while running.
- [ ] **Step 2: FAIL. Step 3: implement. Step 4: PASS.**
- [ ] **Step 5: Commit `feat(fitness): the workout timer screen`.**

### Task 7: Routines list and routine screen

**Files:**
- Create: `app/routines.tsx`, `app/routine/[id].tsx`, `src/fitness/RoutinesScreen.tsx`, `src/fitness/RoutineScreen.tsx`
- Test: `tests/fitness/routineScreen.test.tsx`

**Interfaces:**
- Routines list: each row name, "type · length · difficulty", "N× done"; New routine (name prompt → creates and opens it).
- Routine screen (spec 8.12): head with name, a Sets / AMRAP switch, stats (exercises, sets, est. minutes, times done, best AMRAP rounds), Start (opens `/workout` with a session for today, using today's workout task when it is this routine), the fields (type, length, difficulty, equipment, time cap for AMRAP), the exercise rows (name, sets × reps, rest, note, media link with a small preview; edit inline, move up/down, delete after a confirm), "+ Add exercise", past sessions (last 8: date, minutes, rounds). Delete routine at the bottom (confirm; its tasks keep the id).

- [ ] **Step 1: Failing tests:** stats for a known routine; adding and moving an exercise changes the order; the switch writes `format`; past sessions list done tasks only.
- [ ] **Step 2: FAIL. Step 3: implement. Step 4: PASS.**
- [ ] **Step 5: Commit `feat(fitness): routines list and routine screen`.**

### Task 8: The Health & Fitness hub and its links

**Files:**
- Create: `app/health.tsx`, `src/fitness/HealthScreen.tsx`, `src/fitness/healthCards.tsx`
- Modify: `src/home/HomeCards.tsx` (Health & Fitness tile → `/health`; drop `health` from `COLLECTION_STAGE`), the PC sidebar and the Collections tab (same link), `app/(tabs)/settings.tsx` and `src/settings/settingsIcons.tsx` (a **Fitness** pane: weekly goal 0–14, training words as an editable list; glyph `fitness`), `app/(tabs)/notes.tsx` (optional `collection` and `section` params filter the list and are written onto a new note)
- Test: `tests/fitness/healthScreen.test.tsx`, `tests/settings/fitnessPane.test.tsx`

**Interfaces:**
- Layout: the shared hub layout (`CardGrid`/`Span`, same as Personal): header picture `HEALTH AND FITNESS.webp`, title "Health & Fitness", subtitle "N workouts this month · N-day streak", pills Today, Habits, Home.
- Cards (inventory §4 spans): **Workouts** (6): this week "n / goal" with a bar when a goal is set, this month, last 30 days, streak, 7 day rings (tap toggles the Work out habit on that day). **Recent workouts** (6): last 8 (date, routine, notes). **Weight**, **Sleep**, **Steps** (4 each): latest, 7-day average, change from last week (↑/↓ with the number, "–" when none), 14 bars (missing days as gaps), a Today input writing the day field. **Routines** (6): rows as on the list, "All routines" link. **Next 30 days** (6): events matching `isTraining`. **Sections** (12): four tiles Health, Fitness, Supplements, Jídelníček, each with the count of notes whose `collection` is `health` and `section` is that id; a tile opens the notes list filtered to it, with New note writing both fields.
- Phone: every card full width (as `spanColumns` already does under 861 px).

- [ ] **Step 1: Failing tests:** the subtitle numbers for fixture days; a ring tap ticks the habit; Weight Today input writes `weight`; the Next 30 days card lists "Gym" and not "Porada"; the Fitness pane saves the goal and a new word.
- [ ] **Step 2: FAIL. Step 3: implement. Step 4: PASS; full suite green.**
- [ ] **Step 5: Commit `feat(fitness): Health & Fitness hub, Settings fitness pane`.**

### Task 9: The stage check

**Files:**
- Create: `docs/superpowers/2026-12-14-stage-5-check.md` (same form as the stage 4 check: numbered steps for the owner on the PC and the iPhone: choose a routine on Today, run a sets session with a reload during a rest, an AMRAP session, the hub numbers, the Fitness pane, two devices editing one routine)

- [ ] **Step 1: Write it. Step 2: Commit `docs: stage 5 check`.**
