import { Text } from 'react-native';
import { screen, waitFor } from '@testing-library/react-native';
import { clearEventCache, writeMonth } from '../../src/calendar/eventCache';
import { EventsProvider, monthsCovering, useEventsActions, useMonthEvents } from '../../src/calendar/EventsProvider';
import { HelperError, type HelperClient } from '../../src/calendar/helperClient';
import type { GoogleEvent } from '../../src/calendar/event';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { withRecords } from '../tasks/fixtures';

const g = (id: string, calendarId = 'A', day = '2026-12-10'): GoogleEvent => ({ id, calendarId, summary: id, start: { date: day }, end: { date: '2026-12-11' } });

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
    ...over,
  } as unknown as HelperClient & { events: jest.Mock };
}

function Probe({ months }: { months: string[] }) {
  const { events, status, loadedAt } = useMonthEvents(months);
  const { canEdit } = useEventsActions();
  return <Text testID="probe">{JSON.stringify({ ids: events.map((e) => e.id), colors: events.map((e) => e.color), status, loadedAt, canEdit })}</Text>;
}
const probe = () => JSON.parse(String(screen.getByTestId('probe').props.children));

async function show(client: HelperClient | null, opts: { hide?: string[]; months?: string[]; twice?: boolean } = {}) {
  const months = opts.months ?? ['2026-12'];
  await withRecords(
    async (_r, store) => {
      if (opts.hide) await createSettingsService(store).update({ calendars: opts.hide.map((id) => ({ id, show: false })) });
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
  await waitFor(() => expect(screen.getAllByTestId('probe').every((p) => JSON.parse(String(p.props.children)).status === 'live')).toBe(true));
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
