// The events every screen shares (Calendar, Today, Home, the Event screen). A month is shown from this
// device's cache at once, then loaded from Google through the helper; hidden calendars are neither asked
// for nor shown. Editing is allowed only while the last load worked ('live'). iCal calendars (spec
// 2026-12-10) load beside Google, each on its own: a failure of one never hides the others' events.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { getAuth } from '../auth';
import { HELPER_URL } from '../config';
import { addDays } from '../days/dates';
import { hiddenCalendarIds, ICAL_PREFIX, icalCalendarId, type IcalCalendar } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { fromGoogle, type CalEvent } from './event';
import { createFeedCache } from './feedCache';
import { icalEvents } from './ical';
import { readCalendars, readMonth, writeCalendars, writeMonth } from './eventCache';
import { createHelperClient, HelperError, type HelperCalendar, type HelperClient } from './helperClient';

export type EventsStatus =
  'not-set-up' | 'loading' | 'live' | 'offline' | 'google-auth' | 'signed-out' | 'not-member' | 'google-not-connected' | 'failed';

interface MonthData {
  events: CalEvent[];
  at: number | null;
}

interface Value {
  client: HelperClient | null;
  status: EventsStatus;
  calendars: HelperCalendar[];
  months: Record<string, MonthData>;
  hidden: Set<string>;
  icalStatus: Record<string, 'ok' | 'failed'>;
  request(months: string[]): void;
  refresh(months: string[]): Promise<void>;
}

// Without a provider (screens tested on their own) there are no events and no helper.
const NO_EVENTS: Value = {
  client: null,
  status: 'not-set-up',
  calendars: [],
  months: {},
  hidden: new Set(),
  icalStatus: {},
  request: () => undefined,
  refresh: async () => undefined,
};
const EventsContext = createContext<Value>(NO_EVENTS);

const STALE_MS = 5 * 60_000;

/** The month keys ('YYYY-MM') a day range touches, both ends included. */
export function monthsCovering(from: string, to: string): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const last = to.slice(0, 7);
  for (let key = from.slice(0, 7); key <= last && out.length < 60;) {
    out.push(key);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    key = `${y}-${String(m).padStart(2, '0')}`;
  }
  return out;
}

const monthRange = (month: string): [string, string] => {
  const from = `${month}-01`;
  const [next] = monthsCovering(addDays(from, 31), addDays(from, 31));
  return [from, `${next}-01`];
};

function statusOf(e: unknown): EventsStatus {
  if (!(e instanceof HelperError)) return 'failed';
  switch (e.kind) {
    case 'gone':
    case 'not-calendar':
    case 'unreachable':
    case 'too-large':
    case 'owner':
    case 'bad-member':
      return 'failed';
    default:
      return e.kind;
  }
}

const isIcal = (e: CalEvent) => e.calendarId.startsWith(ICAL_PREFIX);

/** A month's events after a load: each side (Google, iCal) is replaced, or kept from `prev` when null. */
export function mergeMonth(prev: CalEvent[], google: CalEvent[] | null, ical: CalEvent[] | null): CalEvent[] {
  return [...(google ?? prev.filter((e) => !isIcal(e))), ...(ical ?? prev.filter(isIcal))];
}

const defaultClient = () => (HELPER_URL ? createHelperClient(HELPER_URL, (force) => getAuth().getAccessToken(force)) : null);

/** `client` is for tests; the app uses the helper at HELPER_URL (none until it is set up). */
export function EventsProvider({ children, client: given }: { children: ReactNode; client?: HelperClient | null }) {
  const [client] = useState<HelperClient | null>(() => (given === undefined ? defaultClient() : given));
  const settings = useSharedSettings();
  const hiddenIds = hiddenCalendarIds(settings).sort().join(',');
  const hidden = useMemo(() => new Set(hiddenIds ? hiddenIds.split(',') : []), [hiddenIds]);
  // What a load depends on: hidden calendars and the shown iCal calendars (id, address, colour).
  const shownFeeds = settings.icalCalendars.filter((c) => c.show);
  const feedsKey = JSON.stringify(shownFeeds.map((c) => [c.id, c.url, c.color]));
  const hiddenKey = `${hiddenIds}|${feedsKey}`;
  const feedsRef = useRef<IcalCalendar[]>(shownFeeds);
  const [feedCache] = useState(() => (client ? createFeedCache((url) => client.ical(url)) : null));
  const [icalStatus, setIcalStatus] = useState<Record<string, 'ok' | 'failed'>>({});

  const [status, setStatus] = useState<EventsStatus>(client ? 'loading' : 'not-set-up');
  const [calendars, setCalendars] = useState<HelperCalendar[]>(() => readCalendars() ?? []);
  const [months, setMonths] = useState<Record<string, MonthData>>({});

  const hiddenRef = useRef(hidden);
  const keyRef = useRef(hiddenKey);
  const requested = useRef(new Set<string>());
  const loaded = useRef(new Map<string, string>()); // month -> hiddenKey it was loaded with
  const inflight = useRef(new Map<string, { job: Promise<void>; key: string; gen: number }>());
  const generation = useRef(0); // bumped by refresh: a load started before it is not joined
  const calendarsLoad = useRef<Promise<HelperCalendar[]> | null>(null);

  const monthsRef = useRef(months);
  useEffect(() => {
    hiddenRef.current = hidden;
    monthsRef.current = months;
    keyRef.current = hiddenKey;
    feedsRef.current = JSON.parse(feedsKey).map(([id]: [string]) => settings.icalCalendars.find((c) => c.id === id)!);
  }, [hidden, months, hiddenKey, feedsKey, settings.icalCalendars]);

  const loadCalendars = useCallback((): Promise<HelperCalendar[]> => {
    if (!client) return Promise.resolve([]);
    calendarsLoad.current ??= client.calendars().then(
      (list) => {
        writeCalendars(list);
        setCalendars(list);
        return list;
      },
      (e) => {
        calendarsLoad.current = null; // try again next time
        throw e;
      },
    );
    return calendarsLoad.current;
  }, [client]);

  const load = useCallback(
    function loadMonth(month: string): Promise<void> {
      if (!client) return Promise.resolve();
      const key = keyRef.current;
      const gen = generation.current;
      const running = inflight.current.get(month);
      // A load started with other settings (e.g. before they were read), or before a refresh, is followed by a new one.
      if (running) return running.key === key && running.gen === gen ? running.job : running.job.then(() => loadMonth(month));
      const feeds = feedsRef.current;
      const job = (async () => {
        try {
          const [from, to] = monthRange(month);
          const google = (async () => {
            const list = await loadCalendars();
            const ids = list.map((c) => c.id).filter((id) => !hiddenRef.current.has(id));
            const colour = new Map(list.map((c) => [c.id, c.color]));
            return ids.length ? (await client.events(from, to, ids)).map((g) => fromGoogle(g, colour.get(g.calendarId))) : [];
          })();
          const fetched = feeds.map((c) => feedCache!.get(c.url).then((text) => icalEvents(text, icalCalendarId(c), c.color, from, to)));
          const [g, ...f] = await Promise.allSettled([google, ...fetched]);

          const prev = monthsRef.current[month] ?? readMonth(month) ?? { events: [], at: null };
          // A failed feed keeps the events it had; a removed or hidden one is dropped.
          const ical = feeds.flatMap((c, i) => {
            const r = f[i];
            return r.status === 'fulfilled' ? r.value : prev.events.filter((e) => e.calendarId === icalCalendarId(c));
          });
          const events = mergeMonth(prev.events, g.status === 'fulfilled' ? g.value : null, ical);
          const at = g.status === 'fulfilled' ? Date.now() : prev.at;
          if (at !== null) writeMonth(month, events, at);
          setMonths((all) => ({ ...all, [month]: { events, at } }));
          setIcalStatus((all) => {
            const next = { ...all };
            feeds.forEach((c, i) => (next[c.id] = f[i].status === 'fulfilled' ? 'ok' : 'failed'));
            return next;
          });
          if (g.status === 'fulfilled') {
            loaded.current.set(month, key);
            setStatus('live');
          } else {
            setStatus(statusOf(g.reason));
          }
        } catch (e) {
          setStatus(statusOf(e));
        } finally {
          inflight.current.delete(month);
        }
      })();
      inflight.current.set(month, { job, key, gen });
      return job;
    },
    [client, loadCalendars, feedCache],
  );

  const request = useCallback(
    (wanted: string[]) => {
      const fresh = wanted.filter((m) => !requested.current.has(m));
      if (fresh.length) {
        for (const m of fresh) requested.current.add(m);
        // The cache shows at once; the load replaces it.
        setMonths((all) => {
          const next = { ...all };
          for (const m of fresh) if (!next[m]) next[m] = readMonth(m) ?? { events: [], at: null };
          return next;
        });
      }
      const key = keyRef.current;
      for (const m of wanted) if (loaded.current.get(m) !== key) void load(m);
    },
    [load],
  );

  const refresh = useCallback(
    async (wanted: string[]) => {
      calendarsLoad.current = null; // the calendar list is loaded again too (e.g. after Connect or Disconnect)
      generation.current += 1;
      await Promise.all(
        wanted.map((m) => {
          loaded.current.delete(m);
          return load(m);
        }),
      );
    },
    [load],
  );

  // Without a Google approval or a place on the list, the last calendar list is no longer this person's.
  useEffect(() => {
    if (status !== 'google-not-connected' && status !== 'not-member') return;
    calendarsLoad.current = null;
    writeCalendars([]);
    setCalendars([]);
  }, [status]);

  // Showing, hiding, adding or removing a calendar loads the months on screen again.
  useEffect(() => {
    for (const m of requested.current) if (loaded.current.get(m) !== hiddenKey) void load(m);
  }, [hiddenKey, load]);

  // Back in the foreground: months older than 5 minutes are loaded again.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      for (const m of requested.current) {
        const at = monthsRef.current[m]?.at;
        if (at === null || at === undefined || Date.now() - at > STALE_MS) {
          loaded.current.delete(m);
          void load(m);
        }
      }
    });
    return () => sub?.remove?.();
  }, [load]);

  const value = useMemo<Value>(
    () => ({ client, status, calendars, months, hidden, icalStatus, request, refresh }),
    [client, status, calendars, months, hidden, icalStatus, request, refresh],
  );
  return <EventsContext.Provider value={value}>{children}</EventsContext.Provider>;
}

function useEventsContext(): Value {
  return useContext(EventsContext);
}

/** The events of these months (each event once), from shown calendars only. */
/** `loaded`: every month asked for has been fetched at least once (from Google or this device's cache). */
export function useMonthEvents(months: string[]): { events: CalEvent[]; status: EventsStatus; loadedAt: number | null; loaded: boolean } {
  const v = useEventsContext();
  const key = months.join('|');
  const { request } = v;
  useEffect(() => {
    if (key) request(key.split('|'));
  }, [key, request]);

  return useMemo(() => {
    const seen = new Set<string>();
    const events: CalEvent[] = [];
    let loadedAt: number | null = null;
    for (const m of key ? key.split('|') : []) {
      const data = v.months[m];
      if (!data) continue;
      if (data.at !== null) loadedAt = loadedAt === null ? data.at : Math.min(loadedAt, data.at);
      for (const e of data.events) {
        const id = `${e.calendarId}/${e.id}`;
        if (seen.has(id) || v.hidden.has(e.calendarId)) continue;
        seen.add(id);
        events.push(e);
      }
    }
    const loaded = !!key && key.split('|').every((m) => v.months[m]?.at != null);
    return { events, status: v.status, loadedAt, loaded };
  }, [key, v.months, v.hidden, v.status]);
}

/** The helper, a reload of some months after an edit, and whether editing is possible now. */
export function useEventsActions(): {
  client: HelperClient | null;
  refresh(months: string[]): Promise<void>;
  canEdit: boolean;
  status: EventsStatus;
} {
  const v = useEventsContext();
  return { client: v.client, refresh: v.refresh, canEdit: v.client !== null && v.status === 'live', status: v.status };
}

/** Whether each shown iCal calendar's last fetch worked, by IcalCalendar.id. */
export function useIcalStatus(): Record<string, 'ok' | 'failed'> {
  return useEventsContext().icalStatus;
}

/** The owner's Google calendars as last loaded (for Settings, legends and pickers). */
export function useCalendarList(): HelperCalendar[] {
  return useEventsContext().calendars;
}

/** An event in any month loaded on this device (null when none of them has it). */
export function useLoadedEvent(calendarId: string, id: string): CalEvent | null {
  const { months } = useEventsContext();
  return useMemo(() => {
    for (const m of Object.values(months)) {
      const e = m.events.find((x) => x.calendarId === calendarId && x.id === id);
      if (e) return e;
    }
    return null;
  }, [months, calendarId, id]);
}
