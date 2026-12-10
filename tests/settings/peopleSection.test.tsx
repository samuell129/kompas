import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { clearEventCache } from '../../src/calendar/eventCache';
import { EventsProvider } from '../../src/calendar/EventsProvider';
import { HelperError, type HelperClient, type HelperMember } from '../../src/calendar/helperClient';
import { CalendarSettings } from '../../src/settings/CalendarSettings';
import { confirmAction } from '../../src/ui/confirm';
import { withRecords } from '../tasks/fixtures';

jest.mock('../../src/ui/confirm', () => ({ confirmAction: jest.fn(), confirmDelete: jest.fn() }));

const ME: HelperMember = { driveId: 'OWNER-1', name: 'Samuel', addedAt: 0, googleConnected: true, owner: true };
const ANNA: HelperMember = { driveId: 'ANNA-1', name: 'Anna', addedAt: 1765000000000, googleConnected: true, owner: false };
const PETR: HelperMember = { driveId: 'PETR-1', name: 'Petr', addedAt: 1765100000000, googleConnected: false, owner: false };

function fakeClient(over: Partial<HelperClient> = {}): HelperClient {
  return {
    calendars: jest.fn(async () => []),
    events: jest.fn(async () => []),
    ical: jest.fn(async () => ''),
    whoami: jest.fn(async () => ({ driveId: 'OWNER-1', role: 'owner' as const, setUp: true })),
    connectGoogle: jest.fn(),
    disconnectGoogle: jest.fn(),
    members: jest.fn(async () => [ME, ANNA, PETR]),
    addMember: jest.fn(async () => undefined),
    removeMember: jest.fn(async () => undefined),
    ...over,
  } as unknown as HelperClient;
}

const open = (client: HelperClient) =>
  withRecords(
    async () => undefined,
    <EventsProvider client={client}>
      <CalendarSettings />
    </EventsProvider>,
  );

beforeEach(() => {
  clearEventCache();
  (confirmAction as jest.Mock).mockReset();
});

test('the owner sees People: themselves without Remove, members with their Google state', async () => {
  await open(fakeClient());
  expect(await screen.findByText('People')).toBeTruthy();
  expect(await screen.findByText('You')).toBeTruthy();
  expect(screen.getByText('Anna')).toBeTruthy();
  expect(screen.getByText('Petr')).toBeTruthy();
  expect(screen.getAllByText('Google connected')).toHaveLength(2);
  expect(screen.getByText('Google not connected')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Remove Anna' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Remove Samuel' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Remove You' })).toBeNull();
});

test('a member does not see People', async () => {
  const client = fakeClient({ whoami: jest.fn(async () => ({ driveId: 'ANNA-1', role: 'member' as const, setUp: true })) });
  await open(client);
  await screen.findByText('Connected');
  await waitFor(() => expect(client.whoami).toHaveBeenCalled());
  await act(async () => {}); // let the whoami answer land before asserting
  expect(screen.queryByText('People')).toBeNull();
});

test('People is hidden when whoami fails', async () => {
  await open(fakeClient({ whoami: jest.fn(async () => Promise.reject(new Error('x'))) }));
  await screen.findByText('Connected');
  expect(screen.queryByText('People')).toBeNull();
});

test('Add sends the id and name, reloads the list and clears the fields', async () => {
  const client = fakeClient();
  await open(client);
  await fireEvent.changeText(await screen.findByLabelText('Kompas id'), 'NEW-1');
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Eva');
  const before = (client.members as jest.Mock).mock.calls.length;
  await fireEvent.press(screen.getByRole('button', { name: 'Add person' }));
  await waitFor(() => expect(client.addMember).toHaveBeenCalledWith('NEW-1', 'Eva'));
  await waitFor(() => expect((client.members as jest.Mock).mock.calls.length).toBeGreaterThan(before));
  await waitFor(() => expect(screen.getByLabelText('Kompas id').props.value).toBe(''));
  expect(screen.getByLabelText('Name').props.value).toBe('');
});

test('Add with an empty field says so and calls nothing', async () => {
  const client = fakeClient();
  await open(client);
  await fireEvent.changeText(await screen.findByLabelText('Kompas id'), 'NEW-1');
  await fireEvent.press(screen.getByRole('button', { name: 'Add person' }));
  expect(await screen.findByText('Fill in both the id and the name.')).toBeTruthy();
  expect(client.addMember).not.toHaveBeenCalled();
});

test('Add failing says the helper can not be reached', async () => {
  const client = fakeClient({ addMember: jest.fn(async () => Promise.reject(new Error('x'))) });
  await open(client);
  await fireEvent.changeText(await screen.findByLabelText('Kompas id'), 'NEW-1');
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Eva');
  await fireEvent.press(screen.getByRole('button', { name: 'Add person' }));
  expect(await screen.findByText("Couldn't reach the helper.")).toBeTruthy();
});

test.each([
  ['owner', 'That is your own id.'],
  ['bad-member', 'Use a name of up to 60 characters.'],
] as const)('Add refused as %s says why', async (kind, text) => {
  await open(fakeClient({ addMember: jest.fn(async () => Promise.reject(new HelperError(kind))) }));
  await fireEvent.changeText(await screen.findByLabelText('Kompas id'), 'NEW-1');
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Eva');
  await fireEvent.press(screen.getByRole('button', { name: 'Add person' }));
  expect(await screen.findByText(text)).toBeTruthy();
  expect(screen.queryByText("Couldn't reach the helper.")).toBeNull();
});

test('the Name field takes up to 60 characters', async () => {
  await open(fakeClient());
  expect((await screen.findByLabelText('Name')).props.maxLength).toBe(60);
});

test('Remove asks first; confirming removes the member', async () => {
  const client = fakeClient();
  await open(client);
  await fireEvent.press(await screen.findByRole('button', { name: 'Remove Anna' }));
  expect(confirmAction).toHaveBeenCalledWith(
    'Remove Anna?',
    'They lose access to this Kompas and their Google approval is deleted.',
    'Remove',
    expect.any(Function),
  );
  expect(client.removeMember).not.toHaveBeenCalled();
  (confirmAction as jest.Mock).mock.calls[0][3]();
  await waitFor(() => expect(client.removeMember).toHaveBeenCalledWith('ANNA-1'));
  await waitFor(() => expect((client.members as jest.Mock).mock.calls.length).toBe(2)); // reloaded
});

test('Remove failing says the helper can not be reached', async () => {
  await open(fakeClient({ removeMember: jest.fn(async () => Promise.reject(new Error('x'))) }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Remove Anna' }));
  (confirmAction as jest.Mock).mock.calls[0][3]();
  expect(await screen.findByText("Couldn't reach the helper.")).toBeTruthy();
});

test('Remove pressed again while a remove is running is ignored', async () => {
  let finish!: () => void;
  const removeMember = jest.fn(() => new Promise<void>((r) => (finish = r)));
  await open(fakeClient({ removeMember }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Remove Anna' }));
  await act(async () => (confirmAction as jest.Mock).mock.calls[0][3]());
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Anna' }));
  await act(async () => {
    for (const call of (confirmAction as jest.Mock).mock.calls) call[3]();
  });
  expect(removeMember).toHaveBeenCalledTimes(1);
  await act(async () => finish());
});
