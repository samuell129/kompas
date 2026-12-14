# Stage 5 check: Health & Fitness, routines, the workout timer

Plan: `docs/superpowers/plans/2026-12-14-stage-5-health.md`. Branch `stage-5`, not merged or deployed yet.

## What is new

- **Health & Fitness** (`/health`), from the Health & Fitness tile in Collections (on Home and in the
  Collections tab):
  - the line "N workouts this month · N-day streak";
  - **Workouts**: this week (with "n / goal" and a bar when a weekly goal is set), this month, the last
    30 days, the streak, and 7 day rings you tap to tick or untick Work out on that day;
  - **Recent workouts**: the last 8, each with its routine and notes;
  - **Weight**, **Sleep**, **Steps**: latest, 7-day average, change from last week, 14 bars, and a
    Today field;
  - **Routines**, **Next 30 days** (calendar events whose title has a training word), and **Sections**
    (Health, Fitness, Supplements, Jídelníček, each with its picture). A section opens the notes list filtered to it, and New
    note there files the note in that section.
- **Routines** (`/routines`) and a **routine** screen:
  - a Sets / AMRAP switch, the stats, and Start;
  - type, length, difficulty, equipment, and a time cap for AMRAP;
  - exercises with sets × reps (or a time such as "45 s"), rest, a note and a picture or video link, each
    edited in place, moved ↑ ↓, or deleted after a confirm;
  - the last 8 sessions, and Delete routine (its past workouts stay).
- **Work out card on Today**: choose a routine and a time. This plans a workout task for that day;
  choosing again moves the same task. **Start now** starts the workout, or **Open timer** opens the one
  already running.
- **The workout timer** (`/workout`):
  - Sets: Start set / Done set / Skip rest, +15 s, Pause, Skip set, Stop (asks first);
  - AMRAP: the countdown, + Round, and the exercises to tick;
  - a pill on every other screen shows the running workout and its clock.
  The workout is kept on this device, so leaving the screen, reloading or closing the app keeps it.
  **Finish** saves it once: on the day's workout task (made when there is none), with the minutes and
  the sets or rounds, and Work out is ticked on the workout's day.
- **Settings → Fitness**: the weekly goal (0–14) and the training words.
- Signals: beeps on the PC and in the iPhone web app (Safari has no vibration), haptic taps in the phone
  app, and the screen is kept on during a workout.

## Files in OneDrive

- `routines/<name>.md` (`type: routine`): `name`, `routineType`, `length`, `difficulty`, `equipment`,
  `format` (`sets` or `amrap`), `timeCap`, and each exercise as its own field `exercise-<key>`
  (`name`, `sets`, `reps`, `rest`, `note`, `media`, `pos`). Two devices editing different exercises
  merge.
- A workout is a task: `tasks/<routine name>.md` with `routine: <id>`, `planned`, and, once finished,
  `status: done`, `completed`, `minutes`, `setsLog` (for example "Squat: 12, 12, skipped") or `rounds`.
- The day file gets `routine` (the routine chosen on Today), `habit-workout`, and `weight`, `sleep`,
  `steps`.
- Notes in a Health section have `collection: health` and `section: health | fitness | supplements |
  jidelnicek`.
- The running workout is not in OneDrive: it is kept only on the device (`kompas.workout`).

## Automated checks

`npx jest`: 118 suites, 1029/1029 passed. `npx tsc --noEmit` and `npx expo lint` are clean.

## Seen on the PC (local web app, not signed in, 14 December 2026)

I only looked at `/health` and tapped nothing. Checked at PC width and at 375 px: the empty cards,
"Sign in to OneDrive to see events", and the four Sections. Nothing was cut off at 375 px.

## The owner's device check (PC, then iPhone)

1. **A routine:** Collections → **Health & Fitness** → **All routines** → **New routine**. Name it
   "Legs". Add two exercises: Squat 3 × 12, rest 60; Plank 2 × "45 s", rest 30. Move Plank up and
   down, and delete a third test exercise (it asks first). The stats show 2 exercises, 5 sets and
   about 8 minutes.
2. **Choose it on Today:** on Today's **Work out** card choose **Legs** and type a time such as 18:00.
   A task "Legs" appears for today at 18:00. Choose another routine: the same task changes, and no
   second task is made.
3. **A sets workout with a reload:** press **Start now**. Start set, then Done set. During the rest,
   reload the page (on the iPhone, close the app and open it again). The rest goes on counting from
   where it was, and the set you did is still there. Use **+15 s** once and let the rest run out. It
   beeps in the last 3 seconds (on the iPhone web app, after the first tap).
4. **A timed set:** on Plank, Start set and wait 45 s. Two beeps come at 0:45. Done set logs the time.
5. **Finish once:** finish all sets and press **Finish** twice quickly. The task "Legs" is done once
   with the minutes and "Squat: 12, 12, 12 …". Work out is ticked on today, and there is one task, not
   two.
6. **The pill:** start a workout and go to Home. The pill shows "Legs" and the clock; tapping it opens
   the timer. Stop asks first and saves nothing.
7. **AMRAP:** switch a routine to **AMRAP** and set a 5-minute time cap. Start it, tick the exercises
   (the last tick adds a round), and use **+ Round**. At 0:00 it stops by itself; Finish saves the
   rounds. The routine's **Best rounds** shows them.
8. **The hub numbers:** after steps 5 and 7, Health & Fitness shows this month's workouts and the
   streak. The Workouts rings match the Habits screen. Tap yesterday's ring: Work out is ticked on
   yesterday's day.
9. **Weight, Sleep, Steps:** type today's weight with a comma ("82,5"). The card shows it as latest,
   and the Today screen's Weight shows the same. Empty the field: the value goes.
10. **Training events:** an event called "Gym" in the next 30 days shows under **Next 30 days**; a
    "Porada" does not. In **Settings → Fitness** add a word such as "box". An event "Box s Petrem"
    now shows.
11. **Weekly goal:** in Settings → Fitness set 3 a week. Workouts shows "n / 3" with a bar.
12. **Sections:** tap **Jídelníček**. The notes list shows only its notes and "Jídelníček" with All
    notes. A New note made there counts on the hub.
13. **Two devices, one routine:** edit Squat's reps on the PC and add an exercise on the iPhone at the
    same time. After sync, both changes are in `routines/legs.md`, with no conflict copy.
14. **Delete a routine:** delete a test routine. Its finished workout tasks stay in Tasks.
