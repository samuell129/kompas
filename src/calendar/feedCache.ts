// iCal calendars (spec 2026-12-10): a feed's text, kept in memory for 5 minutes, so the months asked
// together fetch each address once. Never stored on the device (an address can be secret, a file large).
const FRESH_MS = 5 * 60_000;

export function createFeedCache(fetchText: (url: string) => Promise<string>, now: () => number = Date.now) {
  const texts = new Map<string, { text: string; at: number }>();
  const inflight = new Map<string, Promise<string>>();
  return {
    get(url: string): Promise<string> {
      const kept = texts.get(url);
      if (kept && now() - kept.at <= FRESH_MS) return Promise.resolve(kept.text);
      const running = inflight.get(url);
      if (running) return running;
      const job = fetchText(url).then(
        (text) => {
          texts.set(url, { text, at: now() });
          inflight.delete(url);
          return text;
        },
        (e: unknown) => {
          inflight.delete(url);
          throw e;
        },
      );
      inflight.set(url, job);
      return job;
    },
    forget(url: string) {
      texts.delete(url);
    },
  };
}
export type FeedCache = ReturnType<typeof createFeedCache>;
