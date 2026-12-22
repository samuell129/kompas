// Keeps the one running focus timer for the whole app, remembers it on this device (so a reload or
// closing the app keeps it), and adds the minutes to the task when it ends: when time runs out, on Stop, on Mark done, or
// when a timer is started on another task. The timer is cleared before the minutes are written, so a
// second tap or a reload cannot add them twice.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { dayKey } from '../days/dates';
import { withValue } from '../records/records';
import { useRecords } from '../records/useRecords';
import { deviceStorage } from '../ui/deviceStorage';
import type { RecordFields } from '../records/records';
import { minutesToAdd, pause, remaining, resume, shift, start, type FocusState } from './focus';
import { saveOrTell } from '../ui/notice';

const KEY = 'kompas.focus';

/** The same timer (not just the same task): it was started at the same moment. */
const sameTimer = (a: FocusState, b: FocusState) => !!a && !!b && a.taskId === b.taskId && a.since === b.since;

/** The timer as stored on this device (localStorage on web, expo-sqlite's key-value store on the phone). Never synced. */
export const focusStorage = {
  load(): FocusState {
    try {
      return JSON.parse(deviceStorage.get(KEY) ?? 'null') as FocusState;
    } catch {
      return null;
    }
  },
  save(s: FocusState) {
    deviceStorage.set(KEY, s ? JSON.stringify(s) : null);
  },
};

type FocusApi = {
  state: FocusState;
  start: (taskId: string, title: string) => void;
  pause: () => void;
  resume: () => void;
  shift: (minutes: 5 | -5) => void;
  stop: () => void;
  markDone: () => void;
};

const FocusContext = createContext<FocusApi | null>(null);
// The time apart from the timer: it moves every second while the timer runs, and only what shows the
// time left reads it, so task rows (which only need the timer) do not render again every second.
const FocusClockContext = createContext<number>(0);

/** The focus timer, or null outside FocusProvider (then no play buttons are shown). */
export const useFocus = () => useContext(FocusContext);
/** The time the timer's clock shows; moves every second while the timer runs. */
export const useFocusNow = () => useContext(FocusClockContext);

export function FocusProvider({ children, now = Date.now }: { children: ReactNode; now?: () => number }) {
  const records = useRecords();
  const [state, setState] = useState<FocusState>(() => focusStorage.load());
  const [time, setTime] = useState(() => now());
  // The same timer, for event handlers: two taps in a row must see the first tap's change at once.
  const current = useRef(state);

  const set = useCallback(
    (s: FocusState) => {
      current.current = s;
      focusStorage.save(s);
      setState(s);
      setTime(now());
    },
    [now],
  );

  const finish = useCallback(
    (done: boolean) => {
      // Another tab may have ended this timer already (or started a new one): the stored copy decides,
      // so the minutes are added once however many tabs are open.
      const stored = focusStorage.load();
      const s = sameTimer(stored, current.current) ? stored : null;
      if (!s) {
        current.current = stored;
        setState(stored);
        return;
      }
      const at = now();
      set(null);
      const minutes = minutesToAdd(s, at);
      if (minutes <= 0 && !done) return;
      const today = dayKey(new Date(at));
      // The day it last ran: a timer that ran out unnoticed (the app closed) counts on the day it ended.
      const lastDay = dayKey(new Date(s.endsAt !== null ? Math.min(at, s.endsAt) : at));
      const taskId = s.taskId;
      void saveOrTell(
        'Focus time not saved',
        (): Promise<unknown> => {
          const add = (f: RecordFields) => {
            let next = f;
            if (minutes > 0) {
              next = withValue(next, 'focusMinutes', (Number(f.focusMinutes) || 0) + minutes);
              next = withValue(next, 'focusLast', lastDay);
            }
            return next;
          };
          return done ? records.setTaskStatus(taskId, 'done', today, add) : records.update(taskId, add);
        },
        { key: taskId },
      );
    },
    [now, records, set],
  );

  // Another tab started, paused or stopped the timer: follow it.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEY && e.key !== null) return;
      const s = focusStorage.load();
      current.current = s;
      setState(s);
      setTime(now());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [now]);

  // While it runs: move the clock every second, and end the timer when the time is up.
  const running = state !== null && state.endsAt !== null;
  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const at = now();
      setTime(at);
      const s = current.current;
      if (s && remaining(s, at) <= 0) finish(false);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [running, now, finish]);

  const api = useMemo<FocusApi>(() => {
    const change = (fn: (s: NonNullable<FocusState>, at: number) => FocusState) => {
      const s = current.current;
      if (s) set(fn(s, now()));
    };
    return {
      state,
      start: (taskId, title) => {
        if (current.current?.taskId === taskId) return;
        finish(false);
        set(start(taskId, title, now()));
      },
      pause: () => change(pause),
      resume: () => change(resume),
      shift: (minutes) => change((s, at) => shift(s, minutes, at)),
      stop: () => finish(false),
      markDone: () => finish(true),
    };
  }, [state, now, set, finish]);

  return (
    <FocusContext.Provider value={api}>
      <FocusClockContext.Provider value={time}>{children}</FocusClockContext.Provider>
    </FocusContext.Provider>
  );
}
