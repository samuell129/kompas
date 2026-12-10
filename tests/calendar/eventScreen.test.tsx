import { Alert } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { clearEventCache, writeMonth } from '../../src/calendar/eventCache';
import { EventScreen } from '../../src/calendar/EventScreen';
import { EventsProvider } from '../../src/calendar/EventsProvider';
import { HelperError, type HelperClient } from '../../src/calendar/helperClient';
import type { GoogleEvent } from '../../src/calendar/event';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { withRecords } from '../tasks/fixtures';

jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: jest.fn(), push: jest.fn() }), useFocusEffect: () => undefined }));

const onDone = jest.fn();

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 12, 0) });
  clearEventCache();
  onDone.mockClear();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const EVENTS: GoogleEvent[] = [
  {
    id: 'e1',
    calendarId: 'A',
    summary: 'Dentist',
    start: { dateTime: '2026-12-10T09:00:00+01:00' },
    end: { dateTime: '2026-12-10T10:00:00+01:00' },
  },
  {
    id: 'e5',
    calendarId: 'A',
    summary: 'Sunday service',
    recurringEventId: 'r1',
    start: { dateTime: '2026-12-13T10:00:00+01:00' },
    end: { dateTime: '2026-12-13T11:30:00+01:00' },
  },
];

function fakeClient(over: Partial<HelperClient> = {}): HelperClient {
  return {
    calendars: jest.fn(async () => [
      { id: 'A', name: 'Mine', color: '#111111', primary: true },
      { id: 'B', name: 'Job', color: '#222222', primary: false },
    ]),
    events: jest.fn(async () => EVENTS),
    create: jest.fn(async (cal: string) => ({ ...EVENTS[0], id: 'new', calendarId: cal })),
    update: jest.fn(async () => undefined),
    remove: jest.fn(async () => undefined),
    series: jest.fn(async () => ({ title: 'Sunday service', count: 52 })),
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
const FAMILY = { id: 'a', url: 'https://x.example/a.ics', name: 'Family', color: '#E8590C', show: true };

async function open(props: { calendarId?: string; id?: string; date?: string }, client = fakeClient(), newEventCalendar = '') {
  await withRecords(
    async (_r, store) => {
      if (newEventCalendar) await createSettingsService(store).update({ newEventCalendar });
      await createSettingsService(store).update({ icalCalendars: [FAMILY] });
    },
    <EventsProvider client={client}>
      <EventScreen {...props} onDone={onDone} />
    </EventsProvider>,
  );
  return client;
}

const save = () => screen.getByRole('button', { name: 'Save' });
const ready = () => waitFor(() => expect(save().props.accessibilityState).toMatchObject({ disabled: false }));
const type = async (label: string, text: string) => {
  await fireEvent.changeText(screen.getByLabelText(label), text);
};

test('fields: title, starts, ends, all day, calendar, location, description', async () => {
  await open({ date: '2026-12-10' });
  await ready();
  for (const l of ['Title', 'Starts date', 'Starts time', 'Ends date', 'Ends time', 'Location', 'Description'])
    expect(screen.getByLabelText(l)).toBeTruthy();
  expect(screen.getByLabelText('Starts date').props.value).toBe('2026-12-10');
  expect(screen.getByRole('switch', { name: 'All day' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Calendar Mine', selected: true })).toBeTruthy(); // the primary one
  expect(screen.getByRole('button', { name: 'Calendar Job', selected: false })).toBeTruthy();
});

test('new event saves to the chosen calendar and refreshes its month', async () => {
  const client = await open({ date: '2026-12-10' }, fakeClient(), 'B');
  await ready();
  expect(screen.getByRole('button', { name: 'Calendar Job', selected: true })).toBeTruthy();
  await type('Title', 'Lunch');
  await type('Location', 'Café');
  const loads = (client.events as jest.Mock).mock.calls.length;
  await fireEvent.press(save());
  await waitFor(() => expect(onDone).toHaveBeenCalled());
  expect(client.create).toHaveBeenCalledWith('B', {
    summary: 'Lunch',
    start: { dateTime: '2026-12-10T09:00:00', timeZone: 'Europe/Prague' },
    end: { dateTime: '2026-12-10T10:00:00', timeZone: 'Europe/Prague' },
    location: 'Café',
  });
  expect((client.events as jest.Mock).mock.calls.length).toBeGreaterThan(loads);
});

test('ends before it starts → "Ends before it starts" and nothing is sent', async () => {
  const client = await open({ date: '2026-12-10' });
  await ready();
  await type('Title', 'Lunch');
  await type('Ends time', '08:00');
  await fireEvent.press(save());
  expect(await screen.findByText('Ends before it starts')).toBeTruthy();
  expect(client.create).not.toHaveBeenCalled();
});

test('all day hides the times and sends dates', async () => {
  const client = await open({ date: '2026-12-10' });
  await ready();
  await type('Title', 'Holiday');
  await fireEvent(screen.getByRole('switch', { name: 'All day' }), 'valueChange', true);
  expect(screen.queryByLabelText('Starts time')).toBeNull();
  expect(screen.queryByLabelText('Ends time')).toBeNull();
  await fireEvent.press(save());
  await waitFor(() => expect(client.create).toHaveBeenCalled());
  expect(client.create).toHaveBeenCalledWith('A', { summary: 'Holiday', start: { date: '2026-12-10' }, end: { date: '2026-12-11' } });
});

test('changing a repeating event asks This event / All events and sends that scope', async () => {
  const client = await open({ calendarId: 'A', id: 'e5' });
  await ready();
  expect(screen.getByLabelText('Title').props.value).toBe('Sunday service');
  await type('Title', 'Sunday worship');
  await fireEvent.press(save());
  expect(await screen.findByRole('button', { name: 'This event' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'All events' }));
  await waitFor(() => expect(client.update).toHaveBeenCalled());
  expect(client.update).toHaveBeenCalledWith('A', 'e5', 'all', expect.objectContaining({ summary: 'Sunday worship' }));
});

test('a single event is changed without asking', async () => {
  const client = await open({ calendarId: 'A', id: 'e1' });
  await ready();
  await type('Title', 'Dentist (moved)');
  await fireEvent.press(save());
  await waitFor(() =>
    expect(client.update).toHaveBeenCalledWith('A', 'e1', 'this', expect.objectContaining({ summary: 'Dentist (moved)' })),
  );
  expect(screen.queryByRole('button', { name: 'All events' })).toBeNull();
});

async function deleteAll(client: HelperClient) {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await open({ calendarId: 'A', id: 'e5' }, client);
  await ready();
  await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'All events' }));
  await waitFor(() => expect(alert).toHaveBeenCalled());
  return alert;
}

test('deleting a repeating event, All events: "Delete all 52 events of Sunday service?"', async () => {
  const client = fakeClient();
  const alert = await deleteAll(client);
  expect(alert.mock.calls[0][1]).toBe('Delete all 52 events of Sunday service?');
  const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
  buttons.find((b) => b.text === 'Delete')!.onPress!();
  await waitFor(() => expect(client.remove).toHaveBeenCalledWith('A', 'e5', 'all'));
  await waitFor(() => expect(onDone).toHaveBeenCalled());
});

test('a series of unknown length: "Delete every event of Sunday service?"', async () => {
  const alert = await deleteAll(fakeClient({ series: jest.fn(async () => ({ title: 'Sunday service', count: null })) }));
  expect(alert.mock.calls[0][1]).toBe('Delete every event of Sunday service?');
});

test('a single event: "Delete Dentist?"', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await open({ calendarId: 'A', id: 'e1' });
  await ready();
  await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
  expect(screen.queryByRole('button', { name: 'All events' })).toBeNull();
  expect(alert.mock.calls[0][1]).toBe('Delete Dentist?');
});

test('offline: fields read-only, Save and Delete disabled, note "Editing events needs a connection"', async () => {
  writeMonth(
    '2026-12',
    [{ id: 'e1', calendarId: 'A', title: 'Dentist', start: '2026-12-10 09:00', end: '2026-12-10 10:00', allDay: false }],
    Date.now(),
  );
  await open({ calendarId: 'A', id: 'e1' }, fakeClient({ calendars: jest.fn(async () => Promise.reject(new HelperError('offline'))) }));
  expect(await screen.findByText('Editing events needs a connection')).toBeTruthy();
  expect(screen.getByLabelText('Title').props.editable).toBe(false);
  expect(save().props.accessibilityState).toMatchObject({ disabled: true });
  expect(screen.getByRole('button', { name: 'Delete' }).props.accessibilityState).toMatchObject({ disabled: true });
});

test('an event deleted in Google meanwhile: "This event is gone" after a save attempt', async () => {
  await open({ calendarId: 'A', id: 'e1' }, fakeClient({ update: jest.fn(async () => Promise.reject(new HelperError('gone'))) }));
  await ready();
  await type('Title', 'Dentist 2');
  await fireEvent.press(save());
  expect(await screen.findByText('This event is gone')).toBeTruthy();
  expect(onDone).not.toHaveBeenCalled();
});

test('an iCal event is read only, even while Google editing works', async () => {
  await open({ calendarId: 'ical:a', id: 'uid@x~2026-12-07 10:00' });
  expect(await screen.findByText('From an iCal calendar — read only')).toBeTruthy();
  expect(screen.getByDisplayValue('Choir')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
});

test('an iCal event stays read only after it drops out of the loaded months', async () => {
  const old = {
    id: 'old@x',
    calendarId: 'ical:a',
    color: '#E8590C',
    title: 'Old picnic',
    start: '2026-12-09 12:00',
    end: '2026-12-09 13:00',
    allDay: false,
  };
  writeMonth('2026-12', [{ ...old, readOnly: true as const }], Date.now() - 60_000);
  const client = await open({ calendarId: 'ical:a', id: 'old@x' });
  expect(await screen.findByDisplayValue('Old picnic')).toBeTruthy();
  await waitFor(() => expect(client.ical).toHaveBeenCalled());
  await waitFor(() => expect(client.events).toHaveBeenCalled());
  await screen.findByText('From an iCal calendar — read only');
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
});

test('a new event with no calendar to go to: Save disabled, "No calendar to save to."', async () => {
  const client = await open({ date: '2026-12-10' }, fakeClient({ calendars: jest.fn(async () => []) }));
  expect(await screen.findByText('No calendar to save to.')).toBeTruthy();
  expect(save().props.accessibilityState).toMatchObject({ disabled: true });
  await fireEvent.press(save());
  expect(client.create).not.toHaveBeenCalled();
});
