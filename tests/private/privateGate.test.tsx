// Setting the Private password: only once this device knows what OneDrive holds, and never over a
// password that is already there.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { PrivateGate } from '../../src/private/PrivateGate';
import { lockPrivate, privateMirror } from '../../src/private/privateSession';
import { createVault, type VaultHeader } from '../../src/private/vaultCrypto';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { useSyncStatus } from '../../src/sync/syncStatus';
import { withRecords } from '../tasks/fixtures';

jest.setTimeout(30_000);
const PASSWORD = 'correct horse battery';
let other: { header: VaultHeader };
beforeAll(async () => {
  other = await createVault('the phone password', 1000);
});
afterEach(async () => {
  await act(async () => {
    lockPrivate();
    useSyncStatus.setState({ lastSync: null, status: 'idle' });
    await new Promise((r) => setTimeout(r, 300));
  });
});

const field = () => screen.queryByLabelText('Password (at least 10 characters)');

test('no password can be set before a sync has finished', async () => {
  await withRecords(async () => undefined, <PrivateGate rounds={1000} />);
  expect(await screen.findByText(/Kompas first checks OneDrive/)).toBeTruthy();
  expect(field()).toBeNull();
  await act(async () => useSyncStatus.setState({ lastSync: '2026-12-22T10:00:00Z', status: 'ok' }));
  expect(field()).toBeTruthy();
});

test('a password set on the other device meanwhile is kept, and this one asks for it', async () => {
  useSyncStatus.setState({ lastSync: '2026-12-22T10:00:00Z' });
  const { store } = await withRecords(async () => undefined, <PrivateGate rounds={1000} />);
  await waitFor(() => expect(field()).toBeTruthy());
  await fireEvent.changeText(field()!, PASSWORD);
  await fireEvent.changeText(screen.getByLabelText('Password again'), PASSWORD);
  await fireEvent.press(screen.getByText('Set password'));
  await fireEvent.press(await screen.findByLabelText('I saved the recovery key'));
  const settings = createSettingsService(store);
  const theirs = settings.update({ vault: other.header }); // lands just before this one is written
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  await act(async () => theirs);
  expect(await screen.findByTestId('private-unlock')).toBeTruthy();
  expect((await settings.get()).vault).toEqual(other.header);
});

test('after two devices each set a password, either one opens Private', async () => {
  const mine = await createVault(PASSWORD, 1000);
  await withRecords(
    async (_r, store) => {
      await createSettingsService(store).update({ vault: other.header, vaultOther: [mine.header] });
    },
    <PrivateGate rounds={1000} />,
  );
  await fireEvent.changeText(await screen.findByLabelText('Password'), PASSWORD);
  await fireEvent.press(screen.getByText('Unlock'));
  await waitFor(() => expect(privateMirror()).not.toBeNull());
});
