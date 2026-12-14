// Keeps the one running workout (spec 8.12) for the whole app: remembered on this device (so leaving
// the screen, a reload or closing the app keeps it), a clock that moves every second while it runs,
// the beeps, and the screen kept on. Finish clears the stored session before anything is written,
// so a second tap, another tab or a reload cannot save it twice; then the result goes onto the day's
// workout task (made when there is none) and the Work out habit is ticked on the session's day.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { habitKey, withField } from '../days/dayFields';
import { useDays } from '../notes/NotesContext';
import { withValue, type RecordFields } from '../records/records';
import { useRecords } from '../records/useRecords';
import { withStatus } from '../tasks/task';
import { useTasks } from '../tasks/TasksScreen';
import { deviceStorage } from '../ui/deviceStorage';
import { beep, keepAwake, unlockAudio } from './cues';
import { WORKOUT_HABIT } from './fitnessStats';
import type { Routine } from './routine';
import { finish as finishSession, restLeft, result, setElapsed, startSession, tick, type Session } from './session';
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
const same = (a: Session | null, b: Session | null) => !!a && !!b && a.routineId === b.routineId && a.started === b.started;

export interface SessionApi {
  session: Session | null;
  /** The clock the timer shows; moves every second while a session runs. */
  now: number;
  /** Starts a workout of `routine` for `day` (replacing any running one, unsaved). */
  start: (routine: Routine, day: string, taskId?: string) => void;
  /** Applies one of session.ts's steps to the running session. */
  act: (fn: (s: Session, now: number) => Session) => void;
  /** Saves the result once and ends the session. */
  finish: () => Promise<void>;
  /** Ends the session without saving. */
  stop: () => void;
}

const SessionContext = createContext<SessionApi | null>(null);

/** The running workout, or null outside SessionProvider. */
export const useSession = () => useContext(SessionContext);

export function SessionProvider({ children, now = Date.now }: { children: ReactNode; now?: () => number }) {
  const records = useRecords();
  const days = useDays();
  const tasks = useTasks();
  const tasksRef = useRef(tasks);
  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);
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

  // While it runs: the clock, what time alone changes (a rest running out, the AMRAP cap), the beeps.
  const running = !!session && session.phase !== 'finished' && session.paused === null;
  useEffect(() => {
    if (!running) return;
    const step = () => {
      const at = now();
      setTime(at);
      const s = current.current;
      if (!s) return;
      const left = restLeft(s, at);
      if (left > 0 && left <= 3) beep(1);
      if (s.mode === 'sets' && s.phase === 'set') {
        const target = s.plan[s.ex]?.target;
        if (target && setElapsed(s, at) === target) beep(2);
      }
      const next = tick(s, at);
      if (next !== s) {
        beep(next.phase === 'finished' ? 1 : 2, next.phase === 'finished');
        set(next);
      }
    };
    step();
    const id = setInterval(step, 1000);
    return () => clearInterval(id);
  }, [running, now, set]);

  // The screen stays on while a workout is under way.
  const active = !!session && session.phase !== 'finished';
  useEffect(() => {
    keepAwake(active);
    return () => keepAwake(false);
  }, [active]);

  const finish = useCallback(async () => {
    // The stored copy decides, so the result is saved once however many taps or tabs.
    const stored = load();
    const s = same(stored, current.current) ? stored : null;
    if (!s) {
      current.current = stored;
      setSession(stored);
      return;
    }
    const at = now();
    set(null);
    const r = result(finishSession(s, at), at);
    const apply = (f: RecordFields): RecordFields => {
      let next = withStatus(f, 'done', s.day);
      next = withValue(next, 'minutes', r.minutes);
      if (r.setsLog) next = withValue(next, 'setsLog', r.setsLog);
      if (r.done !== undefined) next = withValue(next, 'done', r.done);
      if (r.rounds !== undefined) next = withValue(next, 'rounds', r.rounds);
      return next;
    };
    try {
      const all = tasksRef.current;
      const own = s.taskId ? all.find((t) => t.id === s.taskId && t.status !== 'done') : undefined;
      const planned = workoutOn(all, s.day);
      const target = own ?? (planned && planned.status !== 'done' && planned.routine === s.routineId ? planned : undefined);
      if (target) await records.update(target.id, apply);
      else
        await records.create(
          'tasks',
          'task',
          s.name,
          apply({
            title: s.name,
            routine: s.routineId,
            planned: s.day,
            priority: 'normal',
            area: 'personal',
            duration: durationFor(r.minutes),
          }),
        );
      await days.update(s.day, (f) => withField(f, habitKey(WORKOUT_HABIT), true));
    } catch (e) {
      console.warn('Saving the workout failed', e);
    }
  }, [now, set, records, days]);

  const api = useMemo<SessionApi>(
    () => ({
      session,
      now: time,
      start: (routine, day, taskId) => {
        unlockAudio();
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
    [session, time, set, now, finish],
  );

  return <SessionContext.Provider value={api}>{children}</SessionContext.Provider>;
}
