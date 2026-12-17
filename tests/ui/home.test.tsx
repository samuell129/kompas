import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createSettingsService } from '../../src/settings/sharedSettings';
import HomeScreen from '../../app/(tabs)/index';
import { createRecordService } from '../../src/records/records';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useFocusEffect: () => undefined, useRouter: () => ({ push: mockPush }) }));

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
        <HomeScreen />
      </NotesProvider>,
    );
    return { store, service };
  }

  test('greets with the shared name and shows the week', async () => {
    await setup('Sam');
    await waitFor(() => expect(screen.getByText('Good morning, Sam.')).toBeTruthy());
    expect(screen.getByText('Tuesday 8 December · Week 50')).toBeTruthy();
  });

  test('without a name the greeting has no comma', async () => {
    await setup();
    await waitFor(() => expect(screen.getByText('Good morning.')).toBeTruthy());
  });

  test('Enter in the capture box saves an idea to the Inbox and clears the box', async () => {
    const { service } = await setup();
    const input = screen.getByPlaceholderText('Capture to Inbox…');
    await fireEvent.changeText(input, 'call mum');
    await fireEvent(input, 'submitEditing');
    await waitFor(async () => {
      const ideas = (await service.list('inbox')).map((r) => r.content);
      expect(ideas.some((c) => c.includes('call mum'))).toBe(true);
    });
    await waitFor(() => expect(screen.getByPlaceholderText('Capture to Inbox…').props.value).toBe(''));
  });

  test('saving says "Saved to Inbox" with Undo, which takes the idea back out', async () => {
    const { service } = await setup();
    const input = screen.getByPlaceholderText('Capture to Inbox…');
    await fireEvent.changeText(input, 'call mum');
    await fireEvent(input, 'submitEditing');
    expect(await screen.findByText('Saved to Inbox')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await service.list('inbox')).toHaveLength(0));
  });

  test('whitespace-only text is ignored', async () => {
    const { store } = await setup();
    const input = screen.getByPlaceholderText('Capture to Inbox…');
    await fireEvent.changeText(input, '   ');
    await fireEvent(input, 'submitEditing');
    await new Promise((r) => setTimeout(r, 20));
    expect(await store.getAll()).toHaveLength(0);
  });

  test('greeting and calendar move to the next day at midnight without a reload', async () => {
    jest.setSystemTime(new Date(2026, 11, 8, 23, 59, 30));
    await setup('Sam');
    await waitFor(() => expect(screen.getByText('Tuesday 8 December · Week 50')).toBeTruthy());
    expect(screen.getByLabelText('Tuesday 8 December, today')).toBeTruthy();
    await jest.advanceTimersByTimeAsync(60_000);
    await waitFor(() => expect(screen.getByText('Wednesday 9 December · Week 50')).toBeTruthy());
    expect(screen.getByLabelText('Wednesday 9 December, today')).toBeTruthy();
    expect(screen.getByText('Good night, Sam.')).toBeTruthy();
  });

  test('the Inbox button shows the count badge "2" with two ideas', async () => {
    await setup(undefined, ['one', 'two']);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Inbox, 2' })).toBeTruthy());
    expect(within(screen.getByRole('button', { name: 'Inbox, 2' })).getByText('2')).toBeTruthy();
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

  test('the Today button opens today in the day screen', async () => {
    await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Today' }));
    expect(mockPush).toHaveBeenCalledWith('/day/2026-12-08');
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
        <HomeScreen />
      </NotesProvider>,
    );
    expect(await screen.findByText('3 open')).toBeTruthy();
    expect(screen.getByText('1 active · 1 on hold')).toBeTruthy();
  });
});
