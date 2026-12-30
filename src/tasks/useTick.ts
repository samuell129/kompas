// The tick of a task in a list. A done one leaves its list at once, so on the web the save waits until the line is drawn
// through it. Leaving the page or closing the app saves right away: a tick is never lost.
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useRecords } from '../records/useRecords';
import { useReducedMotion } from '../ui/appearance';
import { STRIKE_MS } from '../ui/motion';
import { usePageHide } from '../ui/usePageHide';
import type { Task } from './task';
import { tickTask } from './tickTask';

export function useTick(task: Pick<Task, 'id' | 'title' | 'status'>, now: Date): { done: boolean; toggle: () => void } {
  const records = useRecords();
  const still = useReducedMotion() || Platform.OS !== 'web';
  const [ticked, setTicked] = useState(false);
  const waiting = useRef<{ timer: ReturnType<typeof setTimeout>; save: () => void } | null>(null);
  const saveNow = () => {
    const w = waiting.current;
    if (!w) return;
    clearTimeout(w.timer);
    waiting.current = null;
    w.save();
  };
  usePageHide(saveNow);
  useEffect(() => saveNow, []);

  const done = task.status === 'done' || ticked;
  const toggle = () => {
    if (waiting.current) {
      clearTimeout(waiting.current.timer);
      waiting.current = null;
      setTicked(false);
    } else if (still || done) {
      if (!ticked) void tickTask(records, task, now);
    } else {
      setTicked(true);
      // Saved or not, from then on the task itself says whether it is done.
      const save = () => void tickTask(records, task, now).finally(() => setTicked(false));
      waiting.current = { timer: setTimeout(saveNow, STRIKE_MS + 60), save };
    }
  };
  return { done, toggle };
}
