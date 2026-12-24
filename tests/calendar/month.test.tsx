import { StyleSheet } from 'react-native';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { CalendarScreen } from '../../src/calendar/CalendarScreen';
import { clearEventCache, writeMonth } from '../../src/calendar/eventCache';
import { EventsProvider } from '../../src/calendar/EventsProvider';
import { HelperError, type HelperClient } from '../../src/calendar/helperClient';
import type { GoogleEvent } from '../../src/calendar/event';
import { createDayService } from '../../src/days/days';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { Sheet } from '../../src/ui/Sheet';
import { addTask, withRecords } from '../tasks/fixtures';

jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: jest.fn(), push: jest.fn() }), useFocusEffect: () => undefined }));
let mockWidth = 1200;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 900, scale: 1, fontScale: 1 }),
}));

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 12, 0) });
  clearEventCache();
  mockWidth = 1200;
});
afterEach(() => jest.useRealTimers());

const EVENTS: GoogleEvent[] = [
  {
    id: 'e1',
    calendarId: 'A',
    summary: 'Dentist',
    start: { dateTime: '2026-12-10T09:00:00+01:00' },
    end: { dateTime: '2026-12-10T10:00:00+01:00' },
  },
  {
    id: 'e2',
    calendarId: 'B',
    summary: 'Standup',
    start: { dateTime: '2026-12-10T08:00:00+01:00' },
    end: { dateTime: '2026-12-10T08:30:00+01:00' },
  },
  { id: 'e3', calendarId: 'A', summary: 'Trip', start: { date: '2026-12-14' }, end: { date: '2026-12-17' } },
];

function fakeClient(over: Partial<HelperClient> = {}): HelperClient {
  return {
    calendars: jest.fn(async () => [
      { id: 'A', name: 'Mine', color: '#111111', primary: true },
      { id: 'B', name: 'Job', color: '#222222', primary: false },
    ]),
    events: jest.fn(async () => EVENTS),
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
    ical: jest.fn(async () => ICS),
    ...over,
  } as HelperClient;
}
const ICS = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'X-WR-CALNAME:Family',
  'BEGIN:VEVENT',
  'UID:uid@x',
  'DTSTAMP:20261201T000000Z',
  'SUMMARY:Choir',
  'DTSTART:20261207T100000',
  'DTEND:20261207T110000',
  'RRULE:FREQ=WEEKLY',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:p@x',
  'DTSTAMP:20261201T000000Z',
  'SUMMARY:Picnic',
  'DTSTART:20261210T120000',
  'DTEND:20261210T130000',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

const nav = { onOpenTask: jest.fn(), onOpenEvent: jest.fn(), onNewEvent: jest.fn() };

const FEED = (id: string, extra: object = {}) => ({
  id,
  url: `https://x.example/${id}.ics`,
  name: `Feed ${id}`,
  color: '#E8590C',
  show: true,
  ...extra,
});

async function open(
  client: HelperClient | null = fakeClient(),
  ready = '3 events this month',
  icalCalendars: ReturnType<typeof FEED>[] = [],
  initialArea?: string,
) {
  const out = await withRecords(
    async (r, store) => {
      await createSettingsService(store).update({ calendars: [{ id: 'B', show: true, area: 'work' }], icalCalendars });
      await createDayService(store).update('2026-12-07', (f) => ({ ...f, 'habit-bible': true }));
      await addTask(r, 'Call plumber', { planned: '2026-12-10 11:00', area: 'personal' });
      await addTask(r, 'Send invoice', { planned: '2026-12-10 13:00', area: 'work' });
      await addTask(r, 'Buy tiles', { planned: '2026-12-10', area: 'personal' });
    },
    <EventsProvider client={client}>
      <CalendarScreen {...nav} initialArea={initialArea} />
    </EventsProvider>,
  );
  if (client) await waitFor(() => expect(screen.getByText(ready)).toBeTruthy());
  return out;
}

test('header: month, event count, Previous / Today / Next, Month / Week, New event', async () => {
  await open();
  expect(screen.getByText('December 2026')).toBeTruthy();
  for (const name of ['Previous', 'Today', 'Next']) expect(screen.getByRole('button', { name })).toBeTruthy();
  // A calendar's main button makes an event, on the selected day; tasks are added from the day panel.
  nav.onNewEvent.mockClear();
  await fireEvent.press(screen.getAllByRole('button', { name: 'New event' })[0]);
  expect(nav.onNewEvent).toHaveBeenCalledWith('2026-12-08');
  expect(screen.queryByText('New task')).toBeNull();
  expect(screen.getByRole('radio', { name: 'Month', selected: true })).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Week' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(await screen.findByText('January 2027')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Today' }));
  expect(await screen.findByText('December 2026')).toBeTruthy();
});

test('weekday heads, the chosen day, holiday names', async () => {
  await open();
  expect(screen.getByText('Mon')).toBeTruthy();
  expect(screen.getByTestId('day-2026-12-08').props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.getByTestId('day-2026-12-09').props.accessibilityState).toMatchObject({ selected: false });
  expect(screen.getByText('Štědrý den')).toBeTruthy();
});

test('pressing a day in the month chooses it for the day panel and frames it; it does not start an event', async () => {
  await open();
  nav.onNewEvent.mockClear();
  await fireEvent.press(screen.getByTestId('day-2026-12-17'));
  expect(nav.onNewEvent).not.toHaveBeenCalled();
  expect(screen.getByTestId('day-2026-12-17').props.accessibilityState).toMatchObject({ selected: true });
  // The chosen day shows only a frame (owner, 18 Dec): a border, no tint; other days have none.
  const style = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);
  expect(style('day-2026-12-17')).toMatchObject({ borderWidth: 2 });
  expect(style('day-2026-12-17').backgroundColor).toBe('transparent');
  expect(style('day-2026-12-16').borderWidth ?? 0).toBe(0);
});

test('a full day folds its tasks into one line; a multi-day event is one bar', async () => {
  await open();
  const cell = within(screen.getByTestId('day-2026-12-10'));
  expect(cell.getByText('Standup')).toBeTruthy();
  expect(cell.getByText('Dentist')).toBeTruthy();
  expect(cell.getByText('Call plumber')).toBeTruthy(); // five lines fit a cell with no bar above them
  expect(screen.getAllByTestId('bar-e3')).toHaveLength(1);
});

test('on a narrow window events are dots', async () => {
  mockWidth = 390;
  await open();
  expect(within(screen.getByTestId('day-2026-12-10')).queryByText('Standup')).toBeNull();
  expect(screen.getByTestId('day-2026-12-10-dots')).toBeTruthy();
});

test('pressing a day opens its panel: weekday, timed events and tasks, other tasks, habit ring', async () => {
  await open();
  await fireEvent.press(screen.getByTestId('day-2026-12-10'));
  const panel = within(screen.getByTestId('day-panel'));
  expect(panel.getByText('Thursday 10 December')).toBeTruthy();
  expect(panel.getByText('2 events, 3 tasks')).toBeTruthy();
  expect(panel.getAllByText('Dentist').length).toBeGreaterThan(0);
  expect(panel.getByText('Call plumber')).toBeTruthy(); // a timed task
  expect(panel.getByText('Tasks')).toBeTruthy();
  expect(panel.getByText('Buy tiles')).toBeTruthy(); // due that day, no time
  expect(panel.getByRole('button', { name: /^Habits, 0 of \d+ done, open the daily note$/ })).toBeTruthy();
  await fireEvent.press(panel.getAllByText('Dentist')[0]);
  expect(nav.onOpenEvent).toHaveBeenCalledWith('A', 'e1');
});

test('All but Work hides Work calendars and Work tasks', async () => {
  await open();
  await fireEvent.press(screen.getByRole('button', { name: 'Only All but Work' }));
  const cell = within(screen.getByTestId('day-2026-12-10'));
  expect(cell.queryByText('Standup')).toBeNull(); // calendar B is Work
  expect(cell.getByText('Dentist')).toBeTruthy();
  expect(cell.queryByText('Send invoice')).toBeNull();
  expect(cell.getByText('Call plumber')).toBeTruthy();
});

test('+ on a day opens New task with that day planned', async () => {
  await open();
  await fireEvent.press(screen.getByRole('button', { name: 'Add task on Friday 11 December' }));
  expect(await screen.findByLabelText('Planned date')).toBeTruthy();
  expect(screen.getByLabelText('Planned date').props.value).toBe('2026-12-11');
});

test('filters: area chips, Tasks and Events switches, and a legend of the shown calendars', async () => {
  await open();
  // A has no area: listed by name. B is a Work calendar: the legend shows Work, in purple.
  expect(screen.getByTestId('legend-A')).toBeTruthy();
  expect(screen.queryByTestId('legend-B')).toBeNull();
  expect(within(screen.getByTestId('legend-area-work')).getByText('Work')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Only Family' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Only Work' }));
  const cell = () => within(screen.getByTestId('day-2026-12-10'));
  expect(cell().getByText('Standup')).toBeTruthy();
  expect(cell().queryByText('Dentist')).toBeNull();
  expect(screen.getByText('1 event this month')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Only Work' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Events' }));
  expect(screen.getByText('0 events this month')).toBeTruthy();
  expect(cell().queryByText('Standup')).toBeNull();
  expect(cell().getByText('Call plumber')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Tasks' }));
  expect(cell().queryByText('Call plumber')).toBeNull();
});

test('offline shows "Offline — events from 11:42" and the cached events', async () => {
  writeMonth(
    '2026-12',
    [{ id: 'old', calendarId: 'A', title: 'Cached thing', start: '2026-12-09', end: '2026-12-09', allDay: true }],
    new Date(2026, 11, 8, 11, 42).getTime(),
  );
  await open(fakeClient({ calendars: jest.fn(async () => Promise.reject(new HelperError('offline'))) }), 'Offline — events from 11:42');
  expect(screen.getAllByText('Cached thing').length).toBeGreaterThan(0);
});

test('no helper: tasks and holidays still show, with a note', async () => {
  await open(null);
  expect(screen.getByText('Calendar not connected — see Settings')).toBeTruthy();
  expect(within(screen.getByTestId('day-2026-12-10')).getByText('Call plumber')).toBeTruthy();
});

test('Google not connected for this person: a note pointing to Settings', async () => {
  await open(
    fakeClient({ calendars: jest.fn(async () => Promise.reject(new HelperError('google-not-connected'))) }),
    'Google Calendar not connected — see Settings',
  );
});

test('not a member: a note pointing to Settings', async () => {
  await open(
    fakeClient({ calendars: jest.fn(async () => Promise.reject(new HelperError('not-member'))) }),
    'Not on this Kompas yet — see Settings',
  );
});

test('a day cell is not a button around its "+" button (nested <button> breaks the web page)', async () => {
  await open();
  const cell = screen.getByTestId('day-2026-12-11');
  expect(cell.props.accessibilityRole).not.toBe('button');
  expect(cell.props.role).not.toBe('button');
  expect(within(cell).getByRole('button', { name: 'Add task on Friday 11 December' })).toBeTruthy();
});

test('the legend lists shown iCal calendars; the area filter uses their area', async () => {
  const client = fakeClient({
    ical: jest.fn(async (url: string) => (url.endsWith('w.ics') ? ICS : ICS.replace('Picnic', 'Party').replace('Choir', 'Band'))) as never,
  });
  await open(client, '13 events this month', [
    FEED('w', { area: 'work', name: 'Liga' }),
    FEED('p', { area: 'personal' }),
    FEED('h', { show: false }),
  ]);
  // Both shown feeds have an area, so the legend lists the areas (Personal before Work) instead.
  const legend = ['legend-area-personal', 'legend-area-work'];
  expect(legend.map((id) => screen.getByTestId(id))).toHaveLength(2);
  expect(screen.queryByTestId('legend-ical:w')).toBeNull();
  expect(screen.queryByTestId('legend-ical:h')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Only Work' }));
  const cell = () => within(screen.getByTestId('day-2026-12-10'));
  expect(cell().getByText('Picnic')).toBeTruthy();
  // The Work feed's own colour (#E8590C) gives way to Work's purple.
  const tree = JSON.stringify(screen.toJSON());
  expect(tree).toContain('#AF52DE');
  expect(tree).not.toContain('#E8590C');
  expect(cell().queryByText('Party')).toBeNull();
});

test('opens with the Work chip selected when initialArea is work', async () => {
  await open(fakeClient(), '1 event this month', [], 'work');
  expect(screen.getByRole('button', { name: 'Only Work' }).props.accessibilityState).toMatchObject({ selected: true });
  const cell = within(screen.getByTestId('day-2026-12-10'));
  expect(cell.getByText('Standup')).toBeTruthy();
  expect(cell.queryByText('Dentist')).toBeNull();
  expect(cell.queryByText('Call plumber')).toBeNull();
});

test('an unknown initialArea on the calendar shows every area', async () => {
  await open(fakeClient(), '3 events this month', [], 'nope');
  expect(screen.getByRole('button', { name: 'Only Work' }).props.accessibilityState).toMatchObject({ selected: false });
});

test("today's panel has a red now line among its times; another day's has none", async () => {
  await open();
  expect(within(screen.getByTestId('day-panel')).getByTestId('now-line')).toBeTruthy(); // 8 December is today
  expect(within(screen.getByTestId('day-panel')).getByText('Today')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('day-2026-12-10'));
  expect(within(screen.getByTestId('day-panel')).queryByTestId('now-line')).toBeNull();
});

test("the day's tasks are headed Tasks, not Due: one planned for today may be due another day", async () => {
  await open();
  const panel = within(screen.getByTestId('day-panel'));
  expect(panel.getByText('Tasks')).toBeTruthy();
  expect(panel.queryByText(/^Due/)).toBeNull();
});

test("today's list starts with the tasks still late, and only today's", async () => {
  await withRecords(
    async (r) => {
      await addTask(r, 'Pay the bill', { due: '2026-12-05' });
    },
    <CalendarScreen {...nav} />,
  );
  const panel = () => within(screen.getByTestId('day-panel'));
  expect(await panel().findByText('Pay the bill')).toBeTruthy();
  expect(panel().getByText('Tuesday 8 December, 0 events, 1 task')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('day-2026-12-10'));
  expect(panel().queryByText('Pay the bill')).toBeNull();
  // On its own day it is there once, not twice.
  await fireEvent.press(screen.getByTestId('day-2026-12-05'));
  expect(panel().getAllByText('Pay the bill')).toHaveLength(1);
});

test('on a big window the calendar keeps the whole sheet', async () => {
  mockWidth = 2048;
  await withRecords(
    async () => undefined,
    <EventsProvider client={null}>
      <Sheet>
        <CalendarScreen {...nav} />
      </Sheet>
    </EventsProvider>,
  );
  expect(StyleSheet.flatten(screen.getByTestId('sheet').props.style).maxWidth).toBeUndefined();
});
