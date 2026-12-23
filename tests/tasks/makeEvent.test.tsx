import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { clearEventCache } from '../../src/calendar/eventCache';
import { EventsProvider } from '../../src/calendar/EventsProvider';
import { HelperError, type HelperClient } from '../../src/calendar/helperClient';
import type { GoogleEvent } from '../../src/calendar/event';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { TaskScreen } from '../../src/tasks/TaskScreen';
import { addTask, fieldsOf, withRecords, type Records } from './fixtures';
import type { RecordFields } from '../../src/records/records';

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 12, 0) });
  clearEventCache();
});
afterEach(() => jest.useRealTimers());

const nav = { onBack: jest.fn(), onOpenTask: jest.fn(), onOpenRecord: jest.fn(), onOpenEvent: jest.fn() };

function fakeClient(over: Partial<HelperClient> = {}): HelperClient {
  return {
    calendars: jest.fn(async () => [
      { id: 'A', name: 'Mine', color: '#111111', primary: true },
      { id: 'B', name: 'Job', color: '#222222', primary: false },
    ]),
    events: jest.fn(async () => [] as GoogleEvent[]),
    create: jest.fn(async (cal: string) => ({ id: 'ev1', calendarId: cal, start: {}, end: {} }) as GoogleEvent),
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
    ...over,
  } as HelperClient;
}

async function open(fields: RecordFields, client = fakeClient(), body = '') {
  let id = '';
  const out = await withRecords(
    async (r: Records, store) => {
      await createSettingsService(store).update({ newEventCalendar: 'B' });
      id = body
        ? await r.create('tasks', 'task', 'Fit tiles', { title: 'Fit tiles', status: 'open', ...fields }, body)
        : await addTask(r, 'Fit tiles', fields);
    },
    <EventsProvider client={client}>
      <ById getId={() => id} />
    </EventsProvider>,
  );
  await screen.findByLabelText('Title');
  await fireEvent.press(await screen.findByRole('button', { name: /^Calendar: / }));
  return { ...out, id, client };
}
function ById({ getId }: { getId: () => string }) {
  return <TaskScreen id={getId()} {...nav} />;
}

const makeButton = () => screen.getByRole('button', { name: 'Make event' });
const ready = () => waitFor(() => expect(makeButton().props.accessibilityState).toMatchObject({ disabled: false }));

test('Make event with planned 2026-12-10 09:00 and 90 min creates 09:00–10:30 in newEventCalendar, copies title and description', async () => {
  const { client, store, id } = await open({ planned: '2026-12-10 09:00', duration: 90 }, fakeClient(), 'Bathroom wall');
  await ready();
  await fireEvent.press(makeButton());
  expect(await screen.findByText('Event created')).toBeTruthy();
  expect(client.create).toHaveBeenCalledWith('B', {
    summary: 'Fit tiles',
    start: { dateTime: '2026-12-10T09:00:00', timeZone: 'Europe/Prague' },
    end: { dateTime: '2026-12-10T10:30:00', timeZone: 'Europe/Prague' },
    description: 'Bathroom wall',
  });
  await waitFor(async () => expect(await fieldsOf(store, id)).toMatchObject({ eventId: 'ev1', eventCalendar: 'B' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Open event' }));
  expect(nav.onOpenEvent).toHaveBeenCalledWith('B', 'ev1');
});

test('Make event without a planned day is disabled: "Plan a day first"', async () => {
  await open({});
  expect(await screen.findByText('Plan a day first')).toBeTruthy();
  expect(makeButton().props.accessibilityState).toMatchObject({ disabled: true });
});

test('planned without a time makes an all-day event', async () => {
  const { client } = await open({ planned: '2026-12-10' });
  await ready();
  await fireEvent.press(makeButton());
  await waitFor(() => expect(client.create).toHaveBeenCalled());
  expect(client.create).toHaveBeenCalledWith('B', { summary: 'Fit tiles', start: { date: '2026-12-10' }, end: { date: '2026-12-11' } });
});

test('a timed task without a duration makes a one-hour event; one past midnight ends the next day', async () => {
  const { client } = await open({ planned: '2026-12-10 23:30' });
  await ready();
  await fireEvent.press(makeButton());
  await waitFor(() => expect(client.create).toHaveBeenCalled());
  expect((client.create as jest.Mock).mock.calls[0][1].end).toEqual({ dateTime: '2026-12-11T00:30:00', timeZone: 'Europe/Prague' });
});

test('after Make event, changing the task does not touch the event', async () => {
  const { client } = await open({ planned: '2026-12-10 09:00', eventId: 'ev1', eventCalendar: 'B' });
  expect(screen.getByText('Event created')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Make event' })).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Title'), 'Fit the tiles');
  await jest.advanceTimersByTimeAsync(1000);
  expect(client.update).not.toHaveBeenCalled();
  expect(client.create).not.toHaveBeenCalled();
});

test('offline: Make event disabled with "Editing events needs a connection"', async () => {
  await open({ planned: '2026-12-10 09:00' }, fakeClient({ calendars: jest.fn(async () => Promise.reject(new HelperError('offline'))) }));
  expect(await screen.findByText('Editing events needs a connection')).toBeTruthy();
  expect(makeButton().props.accessibilityState).toMatchObject({ disabled: true });
});

test('Make event copies the description still being typed, not only what was saved', async () => {
  const { client } = await open({ planned: '2026-12-10 09:00' }, fakeClient(), 'Bathroom wall');
  await ready();
  await fireEvent.changeText(screen.getByLabelText('Description'), 'Bathroom wall, grey grout');
  await fireEvent.press(makeButton()); // before the typing pause has saved the body
  await waitFor(() => expect(client.create).toHaveBeenCalled());
  expect((client.create as jest.Mock).mock.calls[0][1].description).toBe('Bathroom wall, grey grout');
});

test('the event is made but linking it fails: says so, and pressing again only links it', async () => {
  const { client, store, id, records } = await open({ planned: '2026-12-10 09:00' });
  await ready();
  const update = jest.spyOn(records, 'update').mockRejectedValueOnce(new Error('disk full'));
  await fireEvent.press(makeButton());
  expect(await screen.findByText('Event made, but not linked — try again.')).toBeTruthy();
  update.mockRestore();
  await ready();
  await fireEvent.press(makeButton());
  expect(await screen.findByText('Event created')).toBeTruthy();
  expect(client.create).toHaveBeenCalledTimes(1);
  await waitFor(async () => expect(await fieldsOf(store, id)).toMatchObject({ eventId: 'ev1', eventCalendar: 'B' }));
});
