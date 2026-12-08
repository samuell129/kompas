import { useEffect, useState } from 'react';

/** The current time, refreshed every `stepMs` (default 30 s), so dates and the clock roll over by themselves. */
export function useNow(stepMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), stepMs);
    return () => clearInterval(id);
  }, [stepMs]);
  return now;
}
