import { Platform, Text } from 'react-native';
import { act, screen, waitFor } from '@testing-library/react-native';
import { clearEventCache, writeMonth } from '../../src/calendar/eventCache';
import {
  EventsProvider,
  mergeMonth,
  monthsCovering,
  useCalendarList,
  useEventsActions,
  useIcalStatus,
  useMonthEvents,
} from '../../src/calendar/EventsProvider';
import { HelperError, type HelperClient } from '../../src/calendar/helperClient';
import type { GoogleEvent } from '../../src/calendar/event';
import { createSettingsService, type IcalCalendar } from '../../src/settings/sharedSettings';
import type { CalEvent } from '../../src/calendar/event';
import { withRecords } from '../tasks/fixtures';

const g = (id: string, calendarId = 'A', day = '2026-12-10'): GoogleEvent => ({
  id,
  calendarId,
  summary: id,
  start: { date: day },
  end: { date: '2026-12-11' },
});

function fakeClient(over: Partial<HelperClient> = {}): HelperClient & { events: jest.Mock } {
  return {
    calendars: jest.fn(async () => [
      { id: 'A', name: 'Mine', color: '#111111', primary: true },
      { id: 'B', name: 'Work', color: '#222222', primary: false },
    ]),
    events: jest.fn(async () => [g('e1'), g('e2', 'B')]),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    series: jest.fn(),
    verse: jest.fn(),
    whoami: jest.fn(),
    connectGoogle: jest.fn(),
    disconnectGoogle: jest.fn(),
    members: jest.fn(),
    addMember: jest.fn(),
    removeMember: jest.fn(),
    ical: jest.fn(async () => Promise.reject(new HelperError('unreachable'))),
    ...over,
  } as unknown as HelperClient & { events: jest.Mock };
}

function Probe({ months }: { months: string[] }) {
  const { events, status, loadedAt } = useMonthEvents(months);
  const { canEdit } = useEventsActions();
  const ical = useIcalStatus();
  return (
    <Text testID="probe">
      {JSON.stringify({ ids: events.map((e) => e.id), colors: events.map((e) => e.color), status, loadedAt, canEdit, ical })}
    </Text>
  );
}
const probe = () => JSON.parse(String(screen.getByTestId('probe').props.children));

async function show(
  client: HelperClient | null,
  opts: { hide?: string[]; months?: string[]; twice?: boolean; ical?: IcalCalendar[] } = {},
) {
  const months = opts.months ?? ['2026-12'];
  await withRecords(
    async (_r, store) => {
      if (opts.hide) await createSettingsService(store).update({ calendars: opts.hide.map((id) => ({ id, show: false })) });
      if (opts.ical) await createSettingsService(store).update({ icalCalendars: opts.ical });
    },
    <EventsProvider client={client}>
      <Probe months={months} />
      {opts.twice && <Probe months={months} />}
    </EventsProvider>,
  );
}

beforeEach(() => clearEventCache());

test('monthsCovering lists the months of a day range', () => {
  expect(monthsCovering('2026-11-30', '2026-12-06')).toEqual(['2026-11', '2026-12']);
  expect(monthsCovering('2026-12-01', '2026-12-31')).toEqual(['2026-12']);
});

test('shows the cached month at once, then the loaded one, live, with calendar colours', async () => {
  writeMonth('2026-12', [{ id: 'old', calendarId: 'A', title: 'old', start: '2026-12-01', end: '2026-12-01', allDay: true }], 1000);
  let release!: () => void;
  const client = fakeClient({ events: jest.fn(() => new Promise((r) => (release = () => r([g('e1'), g('e2', 'B')])))) as never });
  await show(client);
  await waitFor(() => expect(probe().ids).toEqual(['old']));
  release();
  await waitFor(() => expect(probe()).toMatchObject({ ids: ['e1', 'e2'], colors: ['#111111', '#222222'], status: 'live', canEdit: true }));
  expect(client.events).toHaveBeenCalledWith('2026-12-01', '2027-01-01', ['A', 'B']);
});

test('offline: keeps the cache, says offline with its time, and editing is off', async () => {
  writeMonth('2026-12', [{ id: 'old', calendarId: 'A', title: 'old', start: '2026-12-01', end: '2026-12-01', allDay: true }], 1000);
  await show(fakeClient({ calendars: jest.fn(async () => Promise.reject(new HelperError('offline'))) }));
  await waitFor(() => expect(probe()).toMatchObject({ ids: ['old'], status: 'offline', loadedAt: 1000, canEdit: false }));
});

test('google-auth keeps the cache and says google-auth, not offline', async () => {
  writeMonth('2026-12', [{ id: 'old', calendarId: 'A', title: 'old', start: '2026-12-01', end: '2026-12-01', allDay: true }], 1000);
  await show(fakeClient({ events: jest.fn(async () => Promise.reject(new HelperError('google-auth'))) as never }));
  await waitFor(() => expect(probe()).toMatchObject({ ids: ['old'], status: 'google-auth' }));
});

test('hidden calendars are not asked for and not shown', async () => {
  const client = fakeClient({ events: jest.fn(async () => [g('e1')]) as never });
  await show(client, { hide: ['B'] });
  await waitFor(() => expect(probe().status).toBe('live'));
  expect(client.events).toHaveBeenCalledWith('2026-12-01', '2027-01-01', ['A']);
});

test('two screens asking for the same month make one request', async () => {
  const client = fakeClient();
  await show(client, { twice: true });
  await waitFor(() =>
    expect(screen.getAllByTestId('probe').every((p) => JSON.parse(String(p.props.children)).status === 'live')).toBe(true),
  );
  expect(client.events).toHaveBeenCalledTimes(1);
});

test('an event spanning two months is shown once', async () => {
  const across: GoogleEvent = { id: 'x', calendarId: 'A', start: { date: '2026-11-30' }, end: { date: '2026-12-02' } };
  await show(fakeClient({ events: jest.fn(async () => [across]) as never }), { months: ['2026-11', '2026-12'] });
  await waitFor(() => expect(probe()).toMatchObject({ ids: ['x'], status: 'live' }));
});

test('no helper: not-set-up and nothing is asked', async () => {
  await show(null);
  expect(probe()).toMatchObject({ ids: [], status: 'not-set-up', canEdit: false });
});

describe('the calendar list follows the Google connection', () => {
  let refresh: ((months: string[]) => Promise<void>) | null = null;
  function ListProbe() {
    const list = useCalendarList();
    const { status } = useMonthEvents(['2026-12']);
    refresh = useEventsActions().refresh;
    return <Text testID="list">{JSON.stringify({ names: list.map((c) => c.name), status })}</Text>;
  }
  const list = () => JSON.parse(String(screen.getByTestId('list').props.children));
  const mount = (client: HelperClient) =>
    withRecords(
      async () => undefined,
      <EventsProvider client={client}>
        <ListProbe />
      </EventsProvider>,
    );

  test('refresh loads the calendar list again', async () => {
    const calendars = jest.fn();
    calendars.mockResolvedValueOnce([{ id: 'A', name: 'Old', color: '#111111', primary: true }]);
    calendars.mockResolvedValue([{ id: 'A', name: 'New', color: '#111111', primary: true }]);
    await mount(fakeClient({ calendars }));
    await waitFor(() => expect(list()).toEqual({ names: ['Old'], status: 'live' }));
    await act(() => refresh!(['2026-12']));
    expect(calendars).toHaveBeenCalledTimes(2);
    expect(list()).toEqual({ names: ['New'], status: 'live' });
  });

  test('a refresh while a load is running loads again instead of joining it', async () => {
    let release!: (list: unknown) => void;
    const calendars = jest.fn();
    calendars.mockImplementationOnce(() => new Promise((r) => (release = r)));
    calendars.mockResolvedValue([{ id: 'A', name: 'New', color: '#111111', primary: true }]);
    await mount(fakeClient({ calendars }));
    await waitFor(() => expect(calendars).toHaveBeenCalledTimes(1)); // the first load is waiting for the list
    await act(async () => {
      const again = refresh!(['2026-12']);
      release([{ id: 'A', name: 'Old', color: '#111111', primary: true }]);
      await again;
    });
    expect(calendars).toHaveBeenCalledTimes(2);
    expect(list()).toEqual({ names: ['New'], status: 'live' });
  });

  test('after Disconnect (google-not-connected) the old calendar list is gone', async () => {
    const calendars = jest.fn();
    calendars.mockResolvedValueOnce([{ id: 'A', name: 'Mine', color: '#111111', primary: true }]);
    calendars.mockRejectedValue(new HelperError('google-not-connected'));
    await mount(fakeClient({ calendars }));
    await waitFor(() => expect(list()).toEqual({ names: ['Mine'], status: 'live' }));
    await act(() => refresh!(['2026-12']));
    expect(list()).toEqual({ names: [], status: 'google-not-connected' });
  });

  test('not-member clears the calendar list too', async () => {
    const calendars = jest.fn();
    calendars.mockResolvedValueOnce([{ id: 'A', name: 'Mine', color: '#111111', primary: true }]);
    calendars.mockRejectedValue(new HelperError('not-member'));
    await mount(fakeClient({ calendars }));
    await waitFor(() => expect(list()).toEqual({ names: ['Mine'], status: 'live' }));
    await act(() => refresh!(['2026-12']));
    expect(list()).toEqual({ names: [], status: 'not-member' });
  });
});

describe('iCal calendars', () => {
  const feed = (id: string, show = true): IcalCalendar => ({ id, url: `https://x.example/${id}.ics`, name: id, color: '#E8590C', show });
  const ics = (uid: string) =>
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      `UID:${uid}`,
      'DTSTAMP:20261201T000000Z',
      'DTSTART;VALUE=DATE:20261210',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
  const feeds = (map: Record<string, string | Error>) =>
    jest.fn(async (url: string) => {
      const r = map[url];
      if (r === undefined || r instanceof Error) throw r ?? new HelperError('unreachable');
      return r;
    });
  const cached = (id: string, calendarId: string): CalEvent => ({
    id,
    calendarId,
    title: id,
    start: '2026-12-02',
    end: '2026-12-02',
    allDay: true,
  });

  test('mergeMonth: a null side keeps the previous events of that side', () => {
    const prev = [cached('g', 'A'), cached('i', 'ical:a')];
    expect(mergeMonth(prev, null, [cached('i2', 'ical:a')]).map((e) => e.id)).toEqual(['g', 'i2']);
    expect(mergeMonth(prev, [cached('g2', 'A')], null).map((e) => e.id)).toEqual(['g2', 'i']);
    expect(mergeMonth(prev, null, null)).toEqual(prev);
  });

  test('iCal events show beside Google events, read only, in the feed colour', async () => {
    const client = fakeClient({
      events: jest.fn(async () => [g('e1')]) as never,
      ical: feeds({ 'https://x.example/a.ics': ics('u1') }) as never,
    });
    await show(client, { ical: [feed('a')] });
    await waitFor(() => expect(probe()).toMatchObject({ ids: ['e1', 'u1'], status: 'live', ical: { a: 'ok' } }));
    expect(probe().colors).toEqual(['#111111', '#E8590C']);
  });

  test('Google needing renewal still shows the iCal events, and says google-auth', async () => {
    const client = fakeClient({
      events: jest.fn(async () => Promise.reject(new HelperError('google-auth'))) as never,
      ical: feeds({ 'https://x.example/a.ics': ics('u1') }) as never,
    });
    await show(client, { ical: [feed('a')] });
    await waitFor(() => expect(probe()).toMatchObject({ ids: ['u1'], status: 'google-auth' }));
  });

  test('one failing feed leaves the other, and keeps its own cached events', async () => {
    writeMonth('2026-12', [cached('old-a', 'ical:a')], 1000);
    const client = fakeClient({ events: jest.fn(async () => []) as never, ical: feeds({ 'https://x.example/b.ics': ics('u2') }) as never });
    await show(client, { ical: [feed('a'), feed('b')] });
    await waitFor(() => expect(probe()).toMatchObject({ ical: { a: 'failed', b: 'ok' }, status: 'live' }));
    expect(probe().ids.sort()).toEqual(['old-a', 'u2']);
  });

  test('a hidden iCal calendar is not fetched and not shown', async () => {
    writeMonth('2026-12', [cached('old-a', 'ical:a')], 1000);
    const ical = feeds({ 'https://x.example/a.ics': ics('u1') });
    await show(fakeClient({ events: jest.fn(async () => []) as never, ical: ical as never }), { ical: [feed('a', false)] });
    await waitFor(() => expect(probe().status).toBe('live'));
    expect(probe().ids).toEqual([]);
    expect(ical).not.toHaveBeenCalled();
  });

  test('a feed is fetched once for three months', async () => {
    const ical = feeds({ 'https://x.example/a.ics': ics('u1') });
    await show(fakeClient({ events: jest.fn(async () => []) as never, ical: ical as never }), {
      ical: [feed('a')],
      months: ['2026-11', '2026-12', '2027-01'],
    });
    await waitFor(() => expect(probe()).toMatchObject({ ids: ['u1'], status: 'live' }));
    expect(ical).toHaveBeenCalledTimes(1);
  });

  test('offline after a good load keeps both kinds of cached events', async () => {
    writeMonth('2026-12', [cached('old-g', 'A'), cached('old-i', 'ical:a')], 1000);
    const client = fakeClient({
      calendars: jest.fn(async () => Promise.reject(new HelperError('offline'))),
      ical: jest.fn(async () => Promise.reject(new HelperError('offline'))) as never,
    });
    await show(client, { ical: [feed('a')] });
    await waitFor(() => expect(probe()).toMatchObject({ status: 'offline', loadedAt: 1000, ical: { a: 'failed' } }));
    expect(probe().ids).toEqual(['old-g', 'old-i']);
  });
});

test('on the web, a full localStorage does not stop events loading (they are just not cached)', async () => {
  const os = Platform.OS;
  const had = Object.prototype.hasOwnProperty.call(globalThis, 'localStorage');
  const kept = (globalThis as { localStorage?: unknown }).localStorage;
  const full = {
    getItem: () => null,
    setItem: jest.fn(() => {
      throw Object.assign(new Error('The quota has been exceeded.'), { name: 'QuotaExceededError' });
    }),
    removeItem: () => undefined,
  };
  Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
  Object.defineProperty(globalThis, 'localStorage', { value: full, configurable: true, writable: true });
  try {
    const feed =
      'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:p@x\r\nDTSTAMP:20261201T000000Z\r\nSUMMARY:Picnic\r\nDTSTART:20261210T120000\r\nDTEND:20261210T130000\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n';
    const ical = [{ id: 'f', url: 'https://x.example/a.ics', name: 'Family', color: '#E8590C', show: true }];
    await show(fakeClient({ ical: jest.fn(async () => feed) }), { ical });
    await waitFor(() => expect(probe()).toMatchObject({ ids: ['e1', 'e2', 'p@x'], status: 'live' }));
    expect(full.setItem).toHaveBeenCalled();
  } finally {
    Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    if (had) Object.defineProperty(globalThis, 'localStorage', { value: kept, configurable: true, writable: true });
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});
