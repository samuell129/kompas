// Keeps the one running workout (spec 8.12) for the whole app: remembered on this device (so leaving
// the screen, a reload or closing the app keeps it), a clock that moves every second while it runs,
// the beeps, and the screen kept on. Finish moves the session to a "saving" slot and clears it before
// anything is written, so a second tap, another tab or a reload cannot save it twice; then the result
// goes onto the day's workout task (made when there is none) and the Work out habit is ticked on the
// session's day. The slot is emptied only when both writes are done: a save that fails or is cut off
// is finished the next time the app opens, onto the same task.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { habitKey, withField } from '../days/dayFields';
import { useDays, useFileIndex } from '../notes/NotesContext';
import { withValue, type RecordFields } from '../records/records';
import { isConflictCopy, useRecords } from '../records/useRecords';
import { toTask } from '../tasks/task';
import { deviceStorage } from '../ui/deviceStorage';
import { beep, buzz, keepAwake, unlockAudio } from './cues';
import { WORKOUT_HABIT } from './fitnessStats';
import type { Routine } from './routine';
import { beepsFor, finish as finishSession, restLeft, result, startSession, tick, type Session } from './session';
import { durationFor, workoutOn } from './workoutTask';

export const SESSION_KEY = 'kompas.workout';

const load = (): Session | null => {
  try {
    return JSON.parse(deviceStorage.get(SESSION_KEY) ?? 'null') as Session | null;
  } catch {
    return null;
  }
};
const save = (s: Session | null) => deviceStorage.set(SESSION_KEY, s ? JSON.stringify(s) : null);

/** A finished workout whose save has not completed; `taskId` once its task is known. */
interface Saving {
  s: Session;
  at: number;
  taskId?: string;
}
export const SAVING_KEY = 'kompas.workout.saving';
const loadSaving = (): Saving | null => {
  try {
    return JSON.parse(deviceStorage.get(SAVING_KEY) ?? 'null') as Saving | null;
  } catch {
    return null;
  }
};
const keepSaving = (p: Saving | null) => deviceStorage.set(SAVING_KEY, p ? JSON.stringify(p) : null);
const named = (r: Routine) => r.exercises.some((x) => x.name.trim() !== '');

const same = (a: Session | null, b: Session | null) => !!a && !!b && a.routineId === b.routineId && a.started === b.started;

export interface SessionApi {
  session: Session | null;
  /** The clock the timer shows; moves every second while a session runs. */
  now: number;
  /** Starts a workout of `routine` for `day` (replacing any running one, unsaved). */
  start: (routine: Routine, day: string, taskId?: string) => void;
  /** Applies one of session.ts's steps to the running session. */
  act: (fn: (s: Session, now: number) => Session) => void;
  /** Saves the result once and ends the session; false when the save failed (it is kept and retried). */
  finish: () => Promise<boolean>;
  /** Why the last save failed, until a save succeeds. */
  saveError: string | null;
  /** Tries the kept save again. */
  retrySave: () => Promise<boolean>;
  /** Ends the session without saving. */
  stop: () => void;
}

const SessionContext = createContext<SessionApi | null>(null);

/** The running workout, or null outside SessionProvider. */
export const useSession = () => useContext(SessionContext);

export function SessionProvider({ children, now = Date.now }: { children: ReactNode; now?: () => number }) {
  const records = useRecords();
  const days = useDays();
  const ix = useFileIndex();
  const [saveError, setSaveError] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(() => load());
  const [time, setTime] = useState(() => now());
  // The same session, for event handlers: two taps in a row must see the first tap's change at once.
  const current = useRef(session);

  const set = useCallback(
    (s: Session | null) => {
      current.current = s;
      save(s);
      setSession(s);
      setTime(now());
    },
    [now],
  );

  // Another tab started, changed or ended the session: follow it.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onStorage = (e: StorageEvent) => {
      if (e.key !== SESSION_KEY && e.key !== null) return;
      const s = load();
      current.current = s;
      setSession(s);
      setTime(now());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [now]);

  // While it runs: the clock (4 times a second, so the ring moves smoothly), what time alone changes
  // (a rest running out, a hold reached, the AMRAP's last minute and cap) and its beeps, and a buzz
  // on the last 3, 2, 1 of a rest (obsidian_glass's timer).
  const running = !!session && session.phase !== 'finished' && session.paused === null;
  const buzzed = useRef(0);
  useEffect(() => {
    if (!running) return;
    const step = () => {
      const at = now();
      setTime(at);
      const s = current.current;
      if (!s) return;
      const left = restLeft(s, at);
      if (left > 0 && left <= 3 && buzzed.current !== left) buzz(1);
      buzzed.current = left;
      const next = tick(s, at);
      if (next !== s) {
        const n = beepsFor(s, next);
        if (n) beep(n);
        set(next);
      }
    };
    step();
    const id = setInterval(step, 250);
    return () => clearInterval(id);
  }, [running, now, set]);

  // The screen stays on while a workout is under way.
  const active = !!session && session.phase !== 'finished';
  useEffect(() => {
    keepAwake(active);
    return () => keepAwake(false);
  }, [active]);

  // Writes a kept save: onto its task (found or made once, then remembered), then the habit tick.
  const persist = useCallback(
    async (p: Saving) => {
      const s = p.s;
      const r = result(finishSession(s, p.at), p.at);
      const apply = (f: RecordFields): RecordFields => {
        let next = withValue(f, 'minutes', r.minutes);
        if (r.setsLog) next = withValue(next, 'setsLog', r.setsLog);
        if (r.done !== undefined) next = withValue(next, 'done', r.done);
        if (r.rounds !== undefined) next = withValue(next, 'rounds', r.rounds);
        return next;
      };
      let id = p.taskId;
      if (id) await records.setTaskStatus(id, 'done', s.day, apply);
      else {
        await ix.ready();
        const all = ix
          .inFolder('tasks')
          .filter((e) => !isConflictCopy(e))
          .map(toTask);
        const own = s.taskId ? all.find((t) => t.id === s.taskId && t.status !== 'done') : undefined;
        const planned = workoutOn(all, s.day);
        const target = own ?? (planned && planned.status !== 'done' && planned.routine === s.routineId ? planned : undefined);
        if (target) {
          id = target.id;
          await records.setTaskStatus(id, 'done', s.day, apply);
        } else
          id = await records.create(
            'tasks',
            'task',
            s.name,
            apply({
              title: s.name,
              status: 'done',
              completed: s.day,
              routine: s.routineId,
              planned: s.day,
              priority: 'normal',
              area: 'personal',
              duration: durationFor(r.minutes),
            }),
          );
        keepSaving({ ...p, taskId: id });
      }
      await days.update(s.day, (f) => withField(f, habitKey(WORKOUT_HABIT), true));
      keepSaving(null);
    },
    [records, days, ix],
  );

  const retrySave = useCallback(async () => {
    const p = loadSaving();
    if (!p) return true;
    try {
      await persist(p);
      setSaveError(null);
      return true;
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
      return false;
    }
  }, [persist]);

  // A save that failed or was cut off last time is finished now.
  const recovered = useRef(false);
  useEffect(() => {
    if (recovered.current) return; // once, when the app opens
    recovered.current = true;
    const p = loadSaving();
    if (p)
      persist(p).then(
        () => setSaveError(null),
        (e: unknown) => setSaveError(e instanceof Error ? e.message : String(e)),
      );
  }, [persist]);

  const finish = useCallback(async () => {
    // The stored copy decides, so the result is saved once however many taps or tabs.
    const stored = load();
    const s = same(stored, current.current) ? stored : null;
    if (!s) {
      current.current = stored;
      setSession(stored);
      return true;
    }
    keepSaving({ s, at: now() });
    set(null);
    return retrySave();
  }, [now, set, retrySave]);

  const api = useMemo<SessionApi>(
    () => ({
      session,
      now: time,
      saveError,
      retrySave,
      start: (routine, day, taskId) => {
        unlockAudio();
        if (!named(routine)) return; // nothing to time
        set(startSession(routine, day, now(), taskId));
      },
      act: (fn) => {
        unlockAudio();
        const s = current.current;
        if (s) set(fn(s, now()));
      },
      finish,
      stop: () => set(null),
    }),
    [session, time, set, now, finish, saveError, retrySave],
  );

  return <SessionContext.Provider value={api}>{children}</SessionContext.Provider>;
}
