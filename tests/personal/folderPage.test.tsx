// Folders in Personal and their pages (Stage 10, docs/mockups/folders.png): plain folders, tag chips,
// a private folder set up, unlocked, written in and locked again, Make private, and Delete folder.
import type { Href } from 'expo-router';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { parseNote, serializeNote } from '../../src/model/note';
import { FolderPage } from '../../src/personal/FolderPage';
import { FoldersCard } from '../../src/personal/FoldersCard';
import { lockPrivate, privateMirror } from '../../src/private/privateSession';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { useSyncStatus } from '../../src/sync/syncStatus';
import { withRecords, type MemoryStore } from '../tasks/fixtures';

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.setTimeout(30_000);

const note = (title: string, extra: Record<string, unknown>, tags: string[] = []) =>
  serializeNote({
    id: null,
    type: 'note',
    created: '2026-12-10T10:00:00Z',
    updated: '2026-12-10T10:00:00Z',
    tags,
    extra,
    body: `# ${title}\n\nSome words\n`,
    hadFrontmatter: true,
  });

async function put(store: MemoryStore, localId: string, content: string) {
  await store.put({
    localId,
    driveItemId: null,
    path: `notes/${localId}.md`,
    content,
    baseContent: null,
    remoteETag: null,
    remoteCTag: null,
    dirty: true,
    pendingRename: null,
    deleted: false,
  });
}

async function seed(_r: unknown, store: MemoryStore) {
  await put(store, 'g1', note('Deep Work', { folder: 'growth' }, ['reading']));
  await put(store, 'g2', note('Patience', { folder: 'growth' }, ['character']));
  await put(store, 't1', note('Night walk', { folder: 'thoughts' }));
  await put(store, 'x1', note('Shopping', {}));
}

const live = async (store: MemoryStore) => (await store.getAll()).filter((r) => !r.deleted);
const allText = async (store: MemoryStore) => (await live(store)).map((r) => r.content).join('\n');

beforeEach(() => useSyncStatus.setState({ lastSync: '2026-12-22T10:00:00Z' }));
afterEach(async () => {
  await act(async () => {
    lockPrivate();
    await new Promise((r) => setTimeout(r, 300));
  });
  jest.restoreAllMocks();
});

test('the Folders block: the six starting folders, counts, private ones locked', async () => {
  await withRecords(seed, <FoldersCard onOpen={() => undefined} />);
  expect(await screen.findByLabelText('Growth, 2 notes')).toBeTruthy();
  expect(screen.getByLabelText('Thoughts, 1 note')).toBeTruthy();
  expect(screen.getByLabelText('ID, private, 0 notes, locked')).toBeTruthy();
  expect(screen.getAllByRole('button', { name: /, (\d+ notes?|private, \d+ notes?, locked)$/ })).toHaveLength(6);
});

test('+ New folder: a name, a colour and Private', async () => {
  const { store } = await withRecords(seed, <FoldersCard onOpen={() => undefined} />);
  await fireEvent.press(await screen.findByLabelText('New folder'));
  await fireEvent.changeText(screen.getByLabelText('Folder name'), 'Health records');
  await fireEvent.press(screen.getByLabelText('Colour 3'));
  await fireEvent(screen.getByLabelText('Private'), 'valueChange', true);
  await fireEvent.press(screen.getByText('Create'));
  expect(await screen.findByLabelText('Health records, private, 0 notes, locked')).toBeTruthy();
  const saved = (await createSettingsService(store).get()).personalFolders.at(-1);
  expect(saved).toEqual({ id: 'health-records', name: 'Health records', color: '#30B0C7', private: true });
});

test("a plain folder lists its notes; Growth's tag chips filter, and a new note takes the chosen tag", async () => {
  const opened: Href[] = [];
  const { store } = await withRecords(seed, <FolderPage id="growth" onOpen={(h) => opened.push(h)} onGone={() => undefined} />);
  expect(await screen.findByText('Deep Work')).toBeTruthy();
  expect(screen.queryByText('Shopping')).toBeNull();
  for (const x of ['lessons', 'skills', 'reading', 'character']) expect(screen.getByLabelText(`Only #${x}`)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Only #character'));
  expect(screen.queryByText('Deep Work')).toBeNull();
  expect(screen.getByText('Patience')).toBeTruthy();
  await fireEvent.press(screen.getByText('+ Note'));
  await waitFor(() => expect(opened).toHaveLength(1));
  const made = (await store.get(String(opened[0]).replace('/note/', '')))!;
  expect(parseNote(made.content).extra.folder).toBe('growth');
  expect(parseNote(made.content).tags).toEqual(['character']);
});

test('the Folders block folds on any width and then shows only the count', async () => {
  await withRecords(seed, <FoldersCard onOpen={() => undefined} />);
  await screen.findByLabelText('Growth, 2 notes');
  await fireEvent.press(screen.getByLabelText('Fold Folders'));
  expect(screen.queryByLabelText('Growth, 2 notes')).toBeNull();
  expect(screen.getByText('6 folders, 3 private')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Unfold Folders'));
  expect(screen.getByLabelText('Growth, 2 notes')).toBeTruthy();
});

test('a new, empty folder opens on its welcome card; its tags become the chips', async () => {
  const opened: Href[] = [];
  const { store } = await withRecords(seed, <FolderPage id="wishes" onOpen={(h) => opened.push(h)} onGone={() => undefined} />);
  expect(await screen.findByText('Wishes is empty')).toBeTruthy();
  expect(screen.queryByText('+ Note')).toBeNull(); // one first step, not two
  await fireEvent.press(screen.getByLabelText('Tags for this folder'));
  await fireEvent.changeText(screen.getByLabelText('Tags, separated by spaces'), '#travel home');
  await fireEvent(screen.getByLabelText('Tags, separated by spaces'), 'submitEditing');
  await waitFor(async () =>
    expect((await createSettingsService(store).get()).personalFolders.find((f) => f.id === 'wishes')?.tags).toEqual(['travel', 'home']),
  );
  expect(await screen.findByLabelText('Only #travel')).toBeTruthy();
  await fireEvent.press(screen.getByText('+ Write the first note'));
  await waitFor(() => expect(opened).toHaveLength(1));
  expect(String(opened[0])).toMatch(/^\/note\//);
});

test('a folder page has a Personal button that always goes to Personal', async () => {
  const personal = jest.fn();
  await withRecords(seed, <FolderPage id="growth" onOpen={() => undefined} onGone={() => undefined} onPersonal={personal} />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Personal' }));
  expect(personal).toHaveBeenCalled();
});

test('a private folder: set the password, save the recovery key, write a note; nothing readable is stored; Lock now hides it', async () => {
  const opened: Href[] = [];
  const { store } = await withRecords(seed, <FolderPage id="id" onOpen={(h) => opened.push(h)} onGone={() => undefined} />);
  expect(await screen.findByTestId('folder-locked')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Password (at least 10 characters)'), 'correct horse battery');
  await fireEvent.changeText(screen.getByLabelText('Password again'), 'correct horse battery');
  await fireEvent.press(screen.getByText('Set password'));
  expect(await screen.findByTestId('private-recovery', {}, { timeout: 15_000 })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Continue' }).props.accessibilityState.disabled).toBe(true);
  await fireEvent.press(screen.getByLabelText('I saved the recovery key'));
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByTestId('private-banner')).toBeTruthy();
  expect((await createSettingsService(store).get()).vault).not.toBeNull();

  await fireEvent.press(screen.getByText('+ Write the first note'));
  await waitFor(() => expect(opened).toHaveLength(1));
  const id = String(opened[0]).replace('/private/', '');
  await act(async () => {
    await privateMirror()!.service.saveBody(id, '# Passport\n\nNumber 123456');
    await privateMirror()!.settled();
  });
  expect(await screen.findByText('Passport')).toBeTruthy();
  const file = (await store.get(id))!;
  expect(file.path).toBe(`private/${id}.md`);
  expect(await allText(store)).not.toContain('123456');
  expect(await allText(store)).not.toContain('Passport');

  await fireEvent.press(screen.getByText('Lock now'));
  expect(await screen.findByTestId('folder-locked')).toBeTruthy();
  expect(screen.queryByText('Passport')).toBeNull();
  expect(screen.getAllByText('1 note, locked').length).toBeGreaterThan(0);
});

test('Make private encrypts the folder: its notes leave Notes and come back with Make plain', async () => {
  jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.[1]?.onPress?.());
  const { store } = await withRecords(seed, <FolderPage id="thoughts" onOpen={() => undefined} onGone={() => undefined} />);
  await screen.findByText('Night walk');
  await fireEvent.press(screen.getByLabelText('Options for Thoughts'));
  await fireEvent.press(screen.getByLabelText('Make private…'));
  // No password yet: the setup comes first, then the folder is encrypted.
  await fireEvent.changeText(await screen.findByLabelText('Password (at least 10 characters)'), 'correct horse battery');
  await fireEvent.changeText(screen.getByLabelText('Password again'), 'correct horse battery');
  await fireEvent.press(screen.getByText('Set password'));
  await fireEvent.press(await screen.findByLabelText('I saved the recovery key', {}, { timeout: 15_000 }));
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  await waitFor(async () =>
    expect((await createSettingsService(store).get()).personalFolders.find((f) => f.id === 'thoughts')?.private).toBe(true),
  );
  await waitFor(async () => expect(await allText(store)).not.toContain('Night walk'));
  expect((await live(store)).some((r) => r.path.startsWith('private/'))).toBe(true);
  expect(await screen.findByText('Night walk')).toBeTruthy(); // shown decrypted while unlocked

  await fireEvent.press(screen.getByLabelText('Options for Thoughts'));
  await fireEvent.press(screen.getByLabelText('Make plain…'));
  await waitFor(async () => expect((await live(store)).some((r) => r.path.startsWith('private/'))).toBe(false));
  const back = (await live(store)).map((r) => parseNote(r.content)).find((p) => p.body.includes('Night walk'))!;
  expect(back.extra.folder).toBe('thoughts');
});

test('Delete folder keeps the notes, outside any folder', async () => {
  jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.[1]?.onPress?.());
  const gone = jest.fn();
  const { store } = await withRecords(seed, <FolderPage id="growth" onOpen={() => undefined} onGone={gone} />);
  await screen.findByText('Deep Work');
  await fireEvent.press(screen.getByLabelText('Options for Growth'));
  await fireEvent.press(screen.getByLabelText('Delete folder…'));
  await waitFor(() => expect(gone).toHaveBeenCalled());
  expect((await createSettingsService(store).get()).personalFolders.map((f) => f.id)).not.toContain('growth');
  const deep = (await live(store)).map((r) => parseNote(r.content)).find((p) => p.body.includes('Deep Work'))!;
  expect(deep.extra.folder).toBeUndefined();
});

test('Work has its own Folders block: it starts empty, a new folder is kept in Work’s list, and its page leads back to Work (owner, 21 Dec)', async () => {
  const opened: Href[] = [];
  const { store } = await withRecords(seed, <FoldersCard area="work" onOpen={(h) => opened.push(h)} />);
  expect(await screen.findByTestId('work-folders')).toBeTruthy();
  expect(screen.queryByText('Growth')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'New folder' }));
  await fireEvent.changeText(await screen.findByLabelText('Folder name'), 'Growth');
  await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
  await waitFor(async () => expect((await createSettingsService(store).get()).workFolders.map((f) => f.name)).toEqual(['Growth']));
  const s = await createSettingsService(store).get();
  // Its own id, never Personal's Growth: their notes stay apart.
  expect(s.workFolders[0].id).toBe('work-growth');
  expect(s.personalFolders.filter((f) => f.id === 'growth')).toHaveLength(1);
  await fireEvent.press(await screen.findByRole('button', { name: /^Growth/ }));
  expect(opened).toEqual(['/folder/work-growth']);
});

test('a Work folder’s page says so and has a Work button', async () => {
  const toArea = jest.fn();
  await withRecords(
    async (_r: unknown, st: MemoryStore) => {
      await seed(_r, st);
      await createSettingsService(st).update(() => ({
        workFolders: [{ id: 'work-clients', name: 'Clients', color: '#30B0C7', private: false }],
      }));
    },
    <FolderPage id="work-clients" onOpen={() => undefined} onGone={() => undefined} onArea={toArea} />,
  );
  expect(await screen.findByText('Folder in Work')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Work' }));
  expect(toArea).toHaveBeenCalledWith('work');
});

test('Make private says where the old readable copies go, and shows it again after', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const { store } = await withRecords(
    async (r, st) => {
      await seed(r, st);
      const g1 = (await st.get('g1'))!;
      await st.put({ ...g1, driveItemId: 'D1' });
    },
    <FolderPage id="growth" onOpen={() => undefined} onGone={() => undefined} />,
  );
  await fireEvent.press(await screen.findByLabelText('Options for Growth'));
  await fireEvent.press(screen.getByText('Make private…'));
  expect(alert.mock.calls[0][1]).toMatch(/OneDrive’s recycle bin/);
  await act(async () => void alert.mock.calls[0][2]![1].onPress!());
  await fireEvent.changeText(await screen.findByLabelText(/^Password \(at least/), 'correct horse battery');
  await fireEvent.changeText(screen.getByLabelText('Password again'), 'correct horse battery');
  await fireEvent.press(screen.getByText('Set password'));
  await fireEvent.press(await screen.findByLabelText('I saved the recovery key', {}, { timeout: 20_000 }));
  await fireEvent.press(screen.getByText('Continue'));
  expect(await screen.findByText(/still in OneDrive’s recycle bin/, {}, { timeout: 20_000 })).toBeTruthy();
  expect(await allText(store)).not.toContain('Deep Work');
});

test('a readable note that came back into a private folder is shown, and one tap encrypts it', async () => {
  const { store } = await withRecords(seed, <FolderPage id="thoughts" onOpen={() => undefined} onGone={() => undefined} />);
  await screen.findByText('Night walk');
  // Private in the settings only, as after another device's change came back later than Make private.
  await act(async () => {
    await createSettingsService(store).update((now) => ({
      personalFolders: now.personalFolders.map((f) => (f.id === 'thoughts' ? { ...f, private: true } : f)),
    }));
  });
  expect(await screen.findByText(/1 note here is not encrypted/)).toBeTruthy();
  expect(screen.getByText('Encrypt it')).toBeTruthy();
});
