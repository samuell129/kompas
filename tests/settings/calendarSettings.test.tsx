import { Linking, Platform } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { clearEventCache } from '../../src/calendar/eventCache';
import { EventsProvider } from '../../src/calendar/EventsProvider';
import { HelperError, type HelperClient } from '../../src/calendar/helperClient';
import { CalendarSettings, SETUP_GUIDE_URL } from '../../src/settings/CalendarSettings';
import { createSettingsService, ICAL_COLORS, type IcalCalendar } from '../../src/settings/sharedSettings';
import { withRecords } from '../tasks/fixtures';
import { confirmAction } from '../../src/ui/confirm';

jest.mock('../../src/ui/confirm', () => ({ confirmAction: jest.fn(), confirmDelete: jest.fn() }));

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
    whoami: jest.fn(async () => ({ driveId: 'DRIVE-123', role: 'owner' as const, setUp: true })),
    connectGoogle: jest.fn(),
    disconnectGoogle: jest.fn(async () => undefined),
    members: jest.fn(async () => []),
    addMember: jest.fn(),
    removeMember: jest.fn(),
    ical: jest.fn(async () => FAMILY),
    ...over,
  } as HelperClient;
}

const FAMILY = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-CALNAME:Family\r\nEND:VCALENDAR\r\n';

async function open(client: HelperClient | null, ical?: IcalCalendar[]) {
  return withRecords(
    async (_r, store) => {
      if (ical) await createSettingsService(store).update({ icalCalendars: ical });
    },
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

const rejecting = (kind: ConstructorParameters<typeof HelperError>[0]) => jest.fn(async () => Promise.reject(new HelperError(kind)));

test('not set up with a helper: shows the guide and the Kompas id from whoami', async () => {
  await open(fakeClient({ calendars: rejecting('not-set-up') }));
  expect(await screen.findByText('The helper is not set up yet. Your Kompas id (for OWNER_DRIVE_ID):')).toBeTruthy();
  expect(await screen.findByText('DRIVE-123')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Copy Kompas id' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'How to set it up' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Show my drive id' })).toBeNull();
});

test('not set up: whoami failing says the helper can not be reached', async () => {
  await open(fakeClient({ calendars: rejecting('not-set-up'), whoami: jest.fn(async () => Promise.reject(new HelperError('offline'))) }));
  expect(await screen.findByText("Couldn't reach the helper.")).toBeTruthy();
});

test('whoami saying the helper is not set up shows the not-set-up copy and the guide', async () => {
  const whoami = jest.fn(async () => ({ driveId: 'DRIVE-123', role: 'not-member' as const, setUp: false }));
  await open(fakeClient({ calendars: rejecting('not-member'), whoami }));
  expect(await screen.findByText('The helper is not set up yet. Your Kompas id (for OWNER_DRIVE_ID):')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'How to set it up' })).toBeTruthy();
  expect(screen.queryByText('You are not on this Kompas yet. Send this id to the person who invited you:')).toBeNull();
});

test('after not-set-up (setUp false), a move to not-member asks whoami again and says not on the list', async () => {
  let phase = 0;
  const calendars = jest.fn(async () => Promise.reject(new HelperError(phase === 0 ? 'not-set-up' : 'not-member')));
  const whoami = jest.fn(async () => ({ driveId: 'DRIVE-123', role: 'not-member' as const, setUp: phase !== 0 }));
  await open(fakeClient({ calendars, whoami }));
  expect(await screen.findByText('The helper is not set up yet. Your Kompas id (for OWNER_DRIVE_ID):')).toBeTruthy();
  phase = 1; // adding an iCal calendar loads the month again: the helper is now set up
  await fireEvent.changeText(screen.getByLabelText('Paste an iCal address (https:// or webcal://)'), 'https://x.example/a.ics');
  await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
  expect(await screen.findByText('You are not on this Kompas yet. Send this id to the person who invited you:')).toBeTruthy();
});

test('a later whoami that works clears the old "Couldn\'t reach the helper."', async () => {
  let phase = 0;
  const calendars = jest.fn(async () =>
    phase === 0
      ? Promise.reject(new HelperError('not-set-up'))
      : [
          { id: 'A', name: 'Mine', color: '#111111', primary: true },
          { id: 'B', name: 'Work stuff', color: '#222222', primary: false },
        ],
  );
  const events = jest.fn(async () => (phase === 2 ? Promise.reject(new HelperError('not-member')) : []));
  const whoami = jest.fn(async () =>
    phase === 0 ? Promise.reject(new HelperError('offline')) : { driveId: 'DRIVE-123', role: 'not-member' as const, setUp: true },
  );
  await open(fakeClient({ calendars, events, whoami }));
  expect(await screen.findByText("Couldn't reach the helper.")).toBeTruthy();
  phase = 1; // adding an iCal calendar loads the month again: now it works
  await fireEvent.changeText(screen.getByLabelText('Paste an iCal address (https:// or webcal://)'), 'https://x.example/a.ics');
  await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
  expect(await screen.findByText('Connected')).toBeTruthy();
  phase = 2; // hiding a calendar loads it again: now this person is not on the list
  await fireEvent(screen.getByLabelText('Show Work stuff'), 'valueChange', false);
  expect(await screen.findByText('DRIVE-123')).toBeTruthy();
  expect(screen.queryByText("Couldn't reach the helper.")).toBeNull();
});

test('not on the list: says so, shows the id and a Copy button', async () => {
  await open(fakeClient({ calendars: rejecting('not-member') }));
  expect(await screen.findByText('You are not on this Kompas yet. Send this id to the person who invited you:')).toBeTruthy();
  expect(await screen.findByText('DRIVE-123')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Copy Kompas id' })).toBeTruthy();
});

describe('Google connection', () => {
  beforeEach(() => (confirmAction as jest.Mock).mockReset());

  test('google-not-connected: Connect opens the address, then Done reloads the calendars', async () => {
    const spy = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const calendars = jest.fn().mockRejectedValueOnce(new HelperError('google-not-connected'));
    calendars.mockResolvedValue([{ id: 'A', name: 'Mine', color: '#111111', primary: true }]);
    const client = fakeClient({ calendars, connectGoogle: jest.fn(async () => 'https://accounts.example/auth') });
    await open(client);
    await fireEvent.press(await screen.findByRole('button', { name: 'Connect Google Calendar' }));
    await waitFor(() => expect(spy).toHaveBeenCalledWith('https://accounts.example/auth'));
    expect(client.connectGoogle).toHaveBeenCalled();
    expect(await screen.findByText('Approve in the browser, then come back.')).toBeTruthy();
    expect(calendars).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(await screen.findByText('Connected. Calendars may take a minute to appear.')).toBeTruthy();
    expect(calendars).toHaveBeenCalledTimes(2);
  });

  test('on the web, Connect opens Google in the same tab (Safari blocks a new window after an await)', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockClear().mockResolvedValue(undefined);
    const assign = jest.fn();
    const os = Platform.OS;
    const hadLocation = Object.prototype.hasOwnProperty.call(window, 'location');
    const location = (window as { location?: unknown }).location;
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    Object.defineProperty(window, 'location', { value: { assign }, configurable: true, writable: true });
    try {
      const calendars = rejecting('google-not-connected');
      await open(fakeClient({ calendars, connectGoogle: jest.fn(async () => 'https://accounts.example/auth') }));
      await fireEvent.press(await screen.findByRole('button', { name: 'Connect Google Calendar' }));
      await waitFor(() => expect(assign).toHaveBeenCalledWith('https://accounts.example/auth'));
      expect(openURL).not.toHaveBeenCalledWith('https://accounts.example/auth');
    } finally {
      Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
      if (hadLocation) Object.defineProperty(window, 'location', { value: location, configurable: true, writable: true });
      else delete (window as { location?: unknown }).location;
      openURL.mockRestore();
    }
  });

  test('google-auth: says access needs renewing and offers Connect again', async () => {
    await open(fakeClient({ calendars: rejecting('google-auth') }));
    expect(await screen.findByText('Google access needs renewing.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Connect Google Calendar' })).toBeTruthy();
    expect(screen.queryByText('Do step 5 of the setup guide again.')).toBeNull();
  });

  test('google-auth: Connect opens the address, then Done reloads the calendars', async () => {
    const spy = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const calendars = rejecting('google-auth');
    await open(fakeClient({ calendars, connectGoogle: jest.fn(async () => 'https://accounts.example/auth') }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Connect Google Calendar' }));
    await waitFor(() => expect(spy).toHaveBeenCalledWith('https://accounts.example/auth'));
    expect(await screen.findByText('Approve in the browser, then come back.')).toBeTruthy();
    const before = calendars.mock.calls.length;
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(calendars.mock.calls.length).toBeGreaterThan(before));
    expect(await screen.findByText('Not connected yet.')).toBeTruthy();
  });

  test('Disconnect after connecting does not show the approve step again', async () => {
    jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const calendars = jest.fn().mockRejectedValueOnce(new HelperError('google-not-connected'));
    calendars.mockResolvedValueOnce([{ id: 'A', name: 'Mine', color: '#111111', primary: true }]);
    calendars.mockRejectedValue(new HelperError('google-not-connected')); // after Disconnect the list is asked for again
    let disconnected = false; // the helper then refuses events for this person
    const events = jest.fn(async () => (disconnected ? Promise.reject(new HelperError('google-not-connected')) : []));
    const disconnectGoogle = jest.fn(async () => void (disconnected = true));
    await open(fakeClient({ calendars, events, disconnectGoogle, connectGoogle: jest.fn(async () => 'https://accounts.example/auth') }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Connect Google Calendar' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Done' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Disconnect Google Calendar' }));
    (confirmAction as jest.Mock).mock.calls[0][3]();
    expect(await screen.findByRole('button', { name: 'Connect Google Calendar' })).toBeTruthy();
    expect(screen.queryByText('Approve in the browser, then come back.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
  });

  test('after connecting, a later google-auth offers Connect without the Done step', async () => {
    jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const calendars = jest.fn().mockRejectedValueOnce(new HelperError('google-not-connected'));
    calendars.mockResolvedValue([
      { id: 'A', name: 'Mine', color: '#111111', primary: true },
      { id: 'B', name: 'Work stuff', color: '#222222', primary: false },
    ]);
    let expired = false;
    const events = jest.fn(async () => (expired ? Promise.reject(new HelperError('google-auth')) : []));
    await open(fakeClient({ calendars, events, connectGoogle: jest.fn(async () => 'https://accounts.example/auth') }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Connect Google Calendar' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Done' }));
    expect(await screen.findByText('Connected. Calendars may take a minute to appear.')).toBeTruthy();
    expired = true; // hiding a calendar loads the month again: Google now refuses
    await fireEvent(screen.getByLabelText('Show Work stuff'), 'valueChange', false);
    expect(await screen.findByText('Google access needs renewing.')).toBeTruthy();
    expect(screen.queryByText('Approve in the browser, then come back.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
  });

  test('native: a browser that does not open says so, not that the helper is unreachable', async () => {
    const spy = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no browser'));
    try {
      const connectGoogle = jest.fn(async () => 'https://accounts.example/auth');
      await open(fakeClient({ calendars: rejecting('google-not-connected'), connectGoogle }));
      await fireEvent.press(await screen.findByRole('button', { name: 'Connect Google Calendar' }));
      expect(await screen.findByText("Couldn't open the browser.")).toBeTruthy();
      expect(screen.queryByText("Couldn't reach the helper.")).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });

  test('Connect failing at the helper says so', async () => {
    const connectGoogle = jest.fn(async () => Promise.reject(new HelperError('offline')));
    await open(fakeClient({ calendars: rejecting('google-not-connected'), connectGoogle }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Connect Google Calendar' }));
    expect(await screen.findByText("Couldn't reach the helper.")).toBeTruthy();
  });

  test('Disconnect failing says so; Disconnect working loads the calendars again', async () => {
    const disconnectGoogle = jest.fn().mockRejectedValueOnce(new HelperError('offline')).mockResolvedValue(undefined);
    const client = fakeClient({ disconnectGoogle });
    await open(client);
    await fireEvent.press(await screen.findByRole('button', { name: 'Disconnect Google Calendar' }));
    (confirmAction as jest.Mock).mock.calls[0][3]();
    expect(await screen.findByText("Couldn't reach the helper.")).toBeTruthy();
    const before = (client.calendars as jest.Mock).mock.calls.length;
    await fireEvent.press(screen.getByRole('button', { name: 'Disconnect Google Calendar' }));
    (confirmAction as jest.Mock).mock.calls[1][3]();
    await waitFor(() => expect((client.calendars as jest.Mock).mock.calls.length).toBeGreaterThan(before));
  });

  test('live: Disconnect asks first; confirming disconnects', async () => {
    const client = fakeClient();
    await open(client);
    await fireEvent.press(await screen.findByRole('button', { name: 'Disconnect Google Calendar' }));
    expect(confirmAction).toHaveBeenCalledWith(
      'Disconnect Google Calendar?',
      'Kompas stops showing your Google events. Your calendar itself does not change.',
      'Disconnect',
      expect.any(Function),
    );
    expect(client.disconnectGoogle).not.toHaveBeenCalled();
    (confirmAction as jest.Mock).mock.calls[0][3]();
    await waitFor(() => expect(client.disconnectGoogle).toHaveBeenCalled());
  });
});

describe('iCal calendars', () => {
  const fam: IcalCalendar = { id: 'f1', url: 'https://x.example/a.ics', name: 'Family', color: ICAL_COLORS[0], show: true };
  const add = async (text: string) => {
    await fireEvent.changeText(await screen.findByLabelText('Paste an iCal address (https:// or webcal://)'), text);
    await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
  };
  beforeEach(() => (confirmAction as jest.Mock).mockReset());

  test('shows the section even when Google is not connected', async () => {
    await open(fakeClient({ calendars: jest.fn(async () => Promise.reject(new HelperError('google-auth'))) }));
    expect(await screen.findByText('iCal calendars')).toBeTruthy();
  });

  test('adds a calendar: webcal becomes https, named from the feed, first colour, shown', async () => {
    const client = fakeClient();
    const { store } = await open(client);
    await add('webcal://x.example/a.ics');
    expect(client.ical).toHaveBeenCalledWith('https://x.example/a.ics');
    await waitFor(async () =>
      expect((await settingsIn(store)).icalCalendars).toEqual([
        { id: expect.any(String), url: 'https://x.example/a.ics', name: 'Family', color: ICAL_COLORS[0], show: true },
      ]),
    );
    expect(screen.getByLabelText('Paste an iCal address (https:// or webcal://)').props.value).toBe('');
  });

  test('the name falls back to the host', async () => {
    const { store } = await open(fakeClient({ ical: jest.fn(async () => 'BEGIN:VCALENDAR\r\nEND:VCALENDAR') }));
    await add('https://x.example/a.ics');
    await waitFor(async () => expect((await settingsIn(store)).icalCalendars[0]?.name).toBe('x.example'));
  });

  test('a bad address is refused before asking the helper', async () => {
    const client = fakeClient();
    await open(client);
    await add('http://x.example/a.ics');
    expect(await screen.findByText('Paste an iCal address (https:// or webcal://)', { exact: true })).toBeTruthy();
    expect(client.ical).not.toHaveBeenCalled();
  });

  test.each([
    ['not-calendar', 'That address is not an iCal calendar'],
    ['unreachable', "Couldn't reach that address"],
    ['offline', "Couldn't reach that address"],
    ['too-large', 'That calendar is too large (over 5 MB)'],
  ] as const)('%s: says so and saves nothing', async (kind, message) => {
    const { store } = await open(fakeClient({ ical: jest.fn(async () => Promise.reject(new HelperError(kind))) }));
    await add('https://x.example/a.ics');
    expect(await screen.findByText(message)).toBeTruthy();
    expect((await settingsIn(store)).icalCalendars).toEqual([]);
  });

  test('the address works but saving fails: says so and keeps the address', async () => {
    const { store } = await open(fakeClient());
    jest.spyOn(store, 'put').mockRejectedValue(new Error('disk full'));
    await add('https://x.example/a.ics');
    expect(await screen.findByText("Couldn't save — try again.")).toBeTruthy();
    expect(screen.queryByText("Couldn't reach that address")).toBeNull();
    expect(screen.getByLabelText('Paste an iCal address (https:// or webcal://)').props.value).toBe('https://x.example/a.ics');
  });

  test('the same address again: Already added, nothing fetched', async () => {
    const client = fakeClient();
    await open(client, [fam]);
    await screen.findByLabelText('Show Family');
    await waitFor(() => expect(client.ical).toHaveBeenCalled()); // the provider loads its events
    const before = (client.ical as jest.Mock).mock.calls.length;
    await add('webcal://x.example/a.ics');
    expect(await screen.findByText('Already added')).toBeTruthy();
    expect((client.ical as jest.Mock).mock.calls.length).toBe(before);
  });

  test('the address is never shown', async () => {
    await open(fakeClient(), [fam]);
    expect(await screen.findByLabelText('Show Family')).toBeTruthy();
    expect(screen.queryByText(/x\.example\/a\.ics/)).toBeNull();
  });

  test('show switch and area chips change that calendar only', async () => {
    const other: IcalCalendar = { ...fam, id: 'f2', url: 'https://x.example/b.ics', name: 'Liga' };
    const { store } = await open(fakeClient(), [fam, other]);
    await fireEvent(await screen.findByLabelText('Show Family'), 'valueChange', false);
    await waitFor(async () => expect((await settingsIn(store)).icalCalendars).toEqual([{ ...fam, show: false }, other]));
    expect(screen.getByRole('button', { name: 'Family: Family' })).toBeTruthy(); // Family is a calendar area too
    await fireEvent.press(screen.getByRole('button', { name: 'Family: Work' }));
    await waitFor(async () => expect((await settingsIn(store)).icalCalendars).toEqual([{ ...fam, show: false, area: 'work' }, other]));
  });

  test('remove asks first; confirming removes, cancelling keeps', async () => {
    const { store } = await open(fakeClient(), [fam]);
    await fireEvent.press(await screen.findByRole('button', { name: 'Remove Family' }));
    expect(confirmAction).toHaveBeenCalledWith('Remove Family?', expect.any(String), 'Remove', expect.any(Function));
    expect((await settingsIn(store)).icalCalendars).toEqual([fam]); // not confirmed yet
    (confirmAction as jest.Mock).mock.calls[0][3]();
    await waitFor(async () => expect((await settingsIn(store)).icalCalendars).toEqual([]));
  });

  test('a calendar whose last load failed says so', async () => {
    await open(fakeClient({ ical: jest.fn(async () => Promise.reject(new HelperError('unreachable'))) }), [fam]);
    expect(await screen.findByText("Couldn't read this calendar just now.")).toBeTruthy();
  });
});
