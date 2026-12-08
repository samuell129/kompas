import { Linking } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { clearEventCache } from '../../src/calendar/eventCache';
import { EventsProvider } from '../../src/calendar/EventsProvider';
import { HelperError, type HelperClient } from '../../src/calendar/helperClient';
import { CalendarSettings, SETUP_GUIDE_URL } from '../../src/settings/CalendarSettings';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { withRecords } from '../tasks/fixtures';

function fakeClient(over: Partial<HelperClient> = {}): HelperClient {
  return {
    calendars: jest.fn(async () => [
      { id: 'A', name: 'Mine', color: '#111111', primary: true },
      { id: 'B', name: 'Work stuff', color: '#222222', primary: false },
    ]),
    events: jest.fn(async () => []),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    series: jest.fn(),
    verse: jest.fn(),
    whoami: jest.fn(async () => 'DRIVE-123'),
    ...over,
  } as HelperClient;
}

async function open(client: HelperClient | null) {
  return withRecords(
    async () => undefined,
    <EventsProvider client={client}>
      <CalendarSettings />
    </EventsProvider>,
  );
}
const settingsIn = (store: Parameters<typeof createSettingsService>[0]) => createSettingsService(store).get();

beforeEach(() => clearEventCache());

test('not set up: says so and opens the setup guide', async () => {
  const spy = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await open(null);
  expect(screen.getByText('The calendar helper is not set up yet.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'How to set it up' }));
  expect(spy).toHaveBeenCalledWith(SETUP_GUIDE_URL);
  expect(SETUP_GUIDE_URL).toBe('https://github.com/samuell129/kompas/blob/main/docs/calendar-helper-setup.md');
});

test('connected: lists calendars; Show off and an area are saved', async () => {
  const { store } = await open(fakeClient());
  expect(await screen.findByText('Connected')).toBeTruthy();
  expect(screen.getAllByText('Work stuff').length).toBeGreaterThan(0);
  await fireEvent(screen.getByLabelText('Show Work stuff'), 'valueChange', false);
  await waitFor(async () => expect((await settingsIn(store)).calendars).toEqual([{ id: 'B', show: false }]));
  await fireEvent.press(screen.getByRole('button', { name: 'Work stuff: Work' }));
  await waitFor(async () => expect((await settingsIn(store)).calendars).toEqual([{ id: 'B', show: false, area: 'work' }]));
});

test('New events go to: picks a calendar', async () => {
  const { store } = await open(fakeClient());
  await screen.findByText('Connected');
  await fireEvent.press(screen.getByRole('button', { name: 'New events go to Work stuff' }));
  await waitFor(async () => expect((await settingsIn(store)).newEventCalendar).toBe('B'));
  expect(screen.getByRole('button', { name: 'New events go to Work stuff', selected: true })).toBeTruthy();
});

test('Show my drive id shows the id from the helper', async () => {
  await open(fakeClient({ calendars: jest.fn(async () => Promise.reject(new HelperError('not-set-up'))) }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Show my drive id' }));
  expect(await screen.findByText('DRIVE-123')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Copy drive id' })).toBeTruthy();
});

test('google-auth: says Google access needs renewing and how', async () => {
  await open(fakeClient({ calendars: jest.fn(async () => Promise.reject(new HelperError('google-auth'))) }));
  expect(await screen.findByText('Google access needs renewing.')).toBeTruthy();
  expect(screen.getByText('Do step 5 of the setup guide again.')).toBeTruthy();
});
