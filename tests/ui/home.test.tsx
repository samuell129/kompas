import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createSettingsService } from '../../src/settings/sharedSettings';
import HomeScreen from '../../app/(tabs)/index';
import { createRecordService } from '../../src/records/records';
import { useSyncStatus } from '../../src/sync/syncStatus';
import { NewTaskProvider } from '../../src/tasks/NewTask';
import { readSettings, SETTINGS_PATH } from '../../src/settings/sharedSettings';
import { splitFrontmatter } from '../../src/model/note';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useFocusEffect: () => undefined, useRouter: () => ({ push: mockPush }) }));

/** Home's round menu button, then one of its lines. */
const more = async (name: string) => {
  await fireEvent.press(screen.getByRole('button', { name: 'More for Home' }));
  await fireEvent.press(screen.getByRole('menuitem', { name }));
};

describe('home', () => {
  beforeEach(() => {
    jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 8, 26) });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  async function setup(name?: string, ideas: string[] = []) {
    mockPush.mockClear();
    const store = createMemoryStore();
    const service = createNotesService(store, 'pc');
    if (name) await createSettingsService(store).update({ name });
    for (const idea of ideas) await service.createIdea(idea);
    await render(
      <NotesProvider value={{ store, service }}>
        <NewTaskProvider>
          <HomeScreen />
        </NewTaskProvider>
      </NotesProvider>,
    );
    return { store, service };
  }

  test('no Today and no Habits card (owner, 23 Dec 2026)', async () => {
    await setup();
    expect(screen.getByLabelText('Tuesday 8 December, today')).toBeTruthy(); // the calendar
    expect(screen.queryByText('Today')).toBeNull();
    expect(screen.queryByText('Habits')).toBeNull();
  });

  test('the Tasks line says how many are overdue', async () => {
    const { store } = await setup();
    const r = createRecordService(store);
    await act(async () => {
      await r.create('tasks', 'task', 'Bill', { title: 'Bill', status: 'open', due: '2026-12-05' });
      await r.create('tasks', 'task', 'Paid', { title: 'Paid', status: 'done', due: '2026-12-05' });
    });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Tasks, 1 overdue, 1 open' })).toBeTruthy());
    await act(async () => void (await r.create('tasks', 'task', 'Report', { title: 'Report', status: 'open', due: '2026-12-09' })));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Tasks, 1 overdue, 2 open' })).toBeTruthy());
    expect(screen.getByText('1 overdue')).toBeTruthy();
  });

  test('greets with the shared name and shows the week', async () => {
    await setup('Sam');
    await waitFor(() => expect(screen.getByText(/^Good morning, Sam\. .*week 50$/i)).toBeTruthy());
    expect(screen.getByRole('header', { name: /^Tuesday/ })).toBeTruthy();
  });

  test('signed out: Home says so and how many changes are only here, also while a sync tries', async () => {
    const { service } = await setup(undefined, ['one', 'two']);
    expect(screen.queryByTestId('signed-out')).toBeNull();
    await act(async () => useSyncStatus.setState({ status: 'signed-out' }));
    expect(screen.getByText('2 changes are only on this device.')).toBeTruthy();
    await act(async () => useSyncStatus.setState({ status: 'syncing' }));
    expect(screen.getByTestId('signed-out')).toBeTruthy();
    await act(async () => void (await service.createIdea('three')));
    await waitFor(() => expect(screen.getByText('3 changes are only on this device.')).toBeTruthy());
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(mockPush).toHaveBeenCalledWith('/settings');
    await act(async () => useSyncStatus.setState({ status: 'ok' }));
    expect(screen.queryByTestId('signed-out')).toBeNull();
  });

  test('without a name there is no greeting, only the day and the week', async () => {
    await setup();
    await waitFor(() => expect(screen.getByText(/week 50$/i)).toBeTruthy());
    expect(screen.queryByText(/Good morning/)).toBeNull();
  });

  test('Home has no capture box (owner, 18 Dec 2026): capture lives in the Inbox and on /', async () => {
    await setup();
    await waitFor(() => expect(screen.getByText(/week 50$/i)).toBeTruthy());
    expect(screen.queryByPlaceholderText('Capture to Inbox…')).toBeNull();
  });

  test('greeting and calendar move to the next day at midnight without a reload', async () => {
    jest.setSystemTime(new Date(2026, 11, 8, 23, 59, 30));
    await setup('Sam');
    await waitFor(() => expect(screen.getByRole('header', { name: /^Tuesday/ })).toBeTruthy());
    expect(screen.getByLabelText('Tuesday 8 December, today')).toBeTruthy();
    await jest.advanceTimersByTimeAsync(60_000);
    await waitFor(() => expect(screen.getByRole('header', { name: /^Wednesday/ })).toBeTruthy());
    expect(screen.getByLabelText('Wednesday 9 December, today')).toBeTruthy();
    expect(screen.getByText(/^Good night, Sam\./)).toBeTruthy();
  });

  test('the Inbox button shows the count badge "2" with two ideas', async () => {
    await setup(undefined, ['one', 'two']);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Inbox, 2' })).toBeTruthy());
    expect(
      within(screen.getByTestId('inbox-badge', { includeHiddenElements: true })).getByText('2', { includeHiddenElements: true }),
    ).toBeTruthy();
  });

  test('the Collections card has God and the eight tiles in order; God opens /god, Money opens /money', async () => {
    await setup();
    const names = screen.getAllByTestId('collection-tile').map((n) => n.props.accessibilityLabel);
    expect(names).toEqual(['God', 'Food', 'Travel', 'Entertainment', 'Health & Fitness', 'Books', 'Money', 'Tools', 'Interesting']);
    await fireEvent.press(screen.getByRole('button', { name: 'Money' }));
    expect(mockPush).toHaveBeenCalledWith('/money');
    await fireEvent.press(screen.getByRole('button', { name: 'God' }));
    expect(mockPush).toHaveBeenLastCalledWith('/god');
    await fireEvent.press(screen.getByRole('button', { name: 'Health & Fitness' }));
    expect(mockPush).toHaveBeenLastCalledWith('/health');
  });

  test('Daily note is under the round menu button', async () => {
    await setup();
    await more('Daily note');
    expect(mockPush).toHaveBeenCalledWith('/day/2026-12-08');
  });

  const savedLayout = async (store: Awaited<ReturnType<typeof setup>>['store']) => {
    const r = (await store.getAll()).find((x) => x.path === SETTINGS_PATH);
    return readSettings(r ? splitFrontmatter(r.content)!.fields : null).homeLayout;
  };

  test('Edit Home gives each card Move earlier, Move later and Hide; Done ends it', async () => {
    await setup();
    expect(screen.queryByRole('button', { name: 'Hide Calendar' })).toBeNull();
    await more('Edit Home');
    for (const name of ['Calendar', 'Ongoing', 'Areas', 'Collections']) {
      expect(screen.getByRole('button', { name: `Hide ${name}` })).toBeTruthy();
      expect(screen.getByRole('button', { name: `Move ${name} earlier` })).toBeTruthy();
      expect(screen.getByRole('button', { name: `Move ${name} later` })).toBeTruthy();
    }
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('button', { name: 'Hide Calendar' })).toBeNull();
  });

  test('moving a card saves the order for both devices', async () => {
    const { store } = await setup();
    await more('Edit Home');
    await fireEvent.press(screen.getByRole('button', { name: 'Move Areas earlier' }));
    await waitFor(async () => expect((await savedLayout(store)).order.slice(0, 2)).toEqual(['areas', 'ongoing']));
  });

  test('a hidden card leaves Home; while editing it waits as a row with Show', async () => {
    const { store } = await setup();
    await more('Edit Home');
    await fireEvent.press(screen.getByRole('button', { name: 'Hide Areas' }));
    await waitFor(async () => expect((await savedLayout(store)).hidden).toEqual(['areas']));
    expect(await screen.findByRole('button', { name: 'Show Areas' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Personal/ })).toBeNull());
  });

  test('an empty Ongoing is one line with New task, which opens the New task dialog', async () => {
    await setup();
    expect(await screen.findByText('Nothing open.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'New task' }));
    expect(await screen.findByLabelText('Title')).toBeTruthy(); // the New task dialog
  });

  test('Ongoing with an open task shows Tasks, Projects and Goals', async () => {
    mockPush.mockClear();
    const store = createMemoryStore();
    const service = createNotesService(store, 'pc');
    await createRecordService(store).create('tasks', 'task', 'Call', { title: 'Call', status: 'open' });
    await render(
      <NotesProvider value={{ store, service }}>
        <NewTaskProvider>
          <HomeScreen />
        </NewTaskProvider>
      </NotesProvider>,
    );
    expect(await screen.findByRole('button', { name: /^Tasks/ })).toBeTruthy();
    expect(screen.queryByText('Nothing open.')).toBeNull();
  });
});

describe('home counts', () => {
  test('Home Ongoing: 3 open tasks, 1 active and 1 on-hold project', async () => {
    const store = createMemoryStore();
    const service = createNotesService(store, 'pc');
    const records = createRecordService(store);
    for (const [title, status] of [
      ['A', 'open'],
      ['B', 'active'],
      ['C', 'waiting'],
      ['D', 'done'],
    ])
      await records.create('tasks', 'task', title, { title, status });
    await records.create('projects', 'project', 'Kitchen', { name: 'Kitchen', status: 'active' });
    await records.create('projects', 'project', 'Garden', { name: 'Garden', status: 'on hold' });
    await records.create('projects', 'project', 'Old', { name: 'Old', status: 'done' });
    // Conflict copies are not counted (final review I-7).
    await records.create('tasks', 'task', 'A copy', { title: 'A', status: 'open', conflictOf: 'x' });
    await records.create('projects', 'project', 'Kitchen copy', { name: 'Kitchen', status: 'active', conflictOf: 'y' });
    await render(
      <NotesProvider value={{ store, service, records }}>
        <NewTaskProvider>
          <HomeScreen />
        </NewTaskProvider>
      </NotesProvider>,
    );
    expect(await screen.findByRole('button', { name: 'Tasks, 3 open' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Projects, 1 active, 1 on hold' })).toBeTruthy();
  });

  // The Personal and Work pages count the same way (review of 22 Dec, finding 6).
  test('Areas count open tasks, as the area pages do', async () => {
    const store = createMemoryStore();
    const service = createNotesService(store, 'pc');
    const records = createRecordService(store);
    for (const [title, status, area] of [
      ['A', 'open', 'work'],
      ['B', 'waiting', 'work'],
      ['C', 'done', 'work'],
      ['D', 'open', 'personal'],
    ])
      await records.create('tasks', 'task', title, { title, status, area });
    for (const [name, status, area] of [
      ['Site', 'active', 'work'],
      ['Old site', 'done', 'work'],
      ['Later', 'on hold', 'personal'],
    ])
      await records.create('projects', 'project', name, { name, status, area });
    await render(
      <NotesProvider value={{ store, service, records }}>
        <NewTaskProvider>
          <HomeScreen />
        </NewTaskProvider>
      </NotesProvider>,
    );
    expect(await screen.findByRole('button', { name: 'Work, 2 tasks' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Personal, 1 task' })).toBeTruthy();
  });
});
