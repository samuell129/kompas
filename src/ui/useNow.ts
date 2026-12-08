import { useEffect, useState } from 'react';

/**
 * The current time, refreshed on each whole `stepMs` (default 30 s) of the clock — on the minute
 * for 60 000 — so dates and the clock roll over by themselves, right when they change.
 */
export function useNow(stepMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let id: ReturnType<typeof setTimeout>;
    const schedule = () => {
      id = setTimeout(() => {
        setNow(new Date());
        schedule();
      }, stepMs - (Date.now() % stepMs) + 5);
    };
    schedule();
    return () => clearTimeout(id);
  }, [stepMs]);
  return now;
}
