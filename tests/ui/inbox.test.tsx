import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import InboxScreen from '../../app/(tabs)/inbox';
import { createRecordService } from '../../src/records/records';
import { NewTaskProvider } from '../../src/tasks/NewTask';
import { splitFrontmatter } from '../../src/model/note';

jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  useRouter: () => ({ push: () => undefined, navigate: () => undefined }),
}));

/** An item's round menu button, then one of its lines. */
const item = async (label: string, name: string) => {
  await fireEvent.press(await screen.findByRole('button', { name: `More for ${label}` }));
  await fireEvent.press(screen.getByRole('menuitem', { name }));
};

describe('inbox', () => {
  async function setup() {
    const store = createMemoryStore();
    const service = createNotesService(store, 'pc');
    await render(
      <NotesProvider value={{ store, service }}>
        <NewTaskProvider>
          <InboxScreen />
        </NewTaskProvider>
      </NotesProvider>,
    );
    return { store, service };
  }

  test('typing text and pressing Enter saves an idea and clears the box', async () => {
    await setup();
    const input = screen.getByPlaceholderText('Capture to Inbox…');
    await fireEvent.changeText(input, 'buy milk');
    await fireEvent(input, 'submitEditing');
    await waitFor(() => expect(screen.getByText('buy milk')).toBeTruthy());
    await waitFor(() => expect(screen.getByPlaceholderText('Capture to Inbox…').props.value).toBe(''));
  });

  test('whitespace-only text is ignored', async () => {
    const { store } = await setup();
    const input = screen.getByPlaceholderText('Capture to Inbox…');
    await fireEvent.changeText(input, '   ');
    await fireEvent(input, 'submitEditing');
    await new Promise((r) => setTimeout(r, 20));
    expect(await store.getAll()).toHaveLength(0);
  });

  test('text is kept when saving fails', async () => {
    const { service } = await setup();
    jest.spyOn(service, 'createIdea').mockRejectedValue(new Error('boom'));
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const input = screen.getByPlaceholderText('Capture to Inbox…');
    await fireEvent.changeText(input, 'keep me');
    await fireEvent(input, 'submitEditing');
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByPlaceholderText('Capture to Inbox…').props.value).toBe('keep me');
  });
});

describe('inbox, stage 1', () => {
  beforeEach(() => jest.useFakeTimers({ advanceTimers: true }));
  afterEach(() => jest.useRealTimers());

  async function setup(ideas: string[] = []) {
    const store = createMemoryStore();
    const service = createNotesService(store, 'pc');
    for (const idea of ideas) await service.createIdea(idea);
    await render(
      <NotesProvider value={{ store, service }}>
        <NewTaskProvider>
          <InboxScreen />
        </NewTaskProvider>
      </NotesProvider>,
    );
    if (ideas.length) await waitFor(() => expect(screen.getByText(ideas[ideas.length - 1])).toBeTruthy());
    return { store, service };
  }

  test('pasting a link saves an idea with url', async () => {
    const { service } = await setup();
    const input = screen.getByPlaceholderText('Capture to Inbox…');
    await fireEvent.changeText(input, ' https://www.a.cz/x ');
    await fireEvent(input, 'submitEditing');
    await waitFor(async () => expect(await service.list('inbox')).toHaveLength(1));
    const [r] = await service.list('inbox');
    expect(r.content).toContain('url: https://www.a.cz/x');
    await waitFor(() => expect(screen.getByText('a.cz')).toBeTruthy());
  });

  test('Archive hides the idea; Undo brings it back', async () => {
    await setup(['tidy desk']);
    await item('tidy desk', 'Archive');
    await waitFor(() => expect(screen.queryByText('tidy desk')).toBeNull());
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(screen.getByText('tidy desk')).toBeTruthy());
  });

  test('Delete with Undo inside 5 s keeps the file; after 5 s it is deleted', async () => {
    const { service } = await setup(['one', 'two']);
    await item('one', 'Delete');
    expect(screen.queryByText('one')).toBeNull();
    await jest.advanceTimersByTimeAsync(3000);
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByText('one')).toBeTruthy();
    await jest.advanceTimersByTimeAsync(6000);
    expect(await service.list('inbox')).toHaveLength(2);

    await item('two', 'Delete');
    expect(await service.list('inbox')).toHaveLength(2); // not yet
    await jest.advanceTimersByTimeAsync(5100);
    await waitFor(async () => expect((await service.list('inbox')).map((r) => r.content).join()).not.toContain('two'));
    expect(await service.list('inbox')).toHaveLength(1);
  });

  test('search appears with 7 items and filters by text', async () => {
    await setup(['a1', 'a2', 'a3', 'a4', 'a5', 'a6']);
    expect(screen.queryByLabelText('Search the inbox')).toBeNull();
    const input = screen.getByPlaceholderText('Capture to Inbox…');
    await fireEvent.changeText(input, 'milk run');
    await fireEvent(input, 'submitEditing');
    await waitFor(() => expect(screen.getByLabelText('Search the inbox')).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText('Search the inbox'), 'MILK');
    expect(screen.getByText('milk run')).toBeTruthy();
    expect(screen.queryByText('a3')).toBeNull();
  });

  test('"Inbox zero" with no items, "2 to go through" with two', async () => {
    await setup();
    expect(screen.getByText('Inbox zero')).toBeTruthy();
  });

  test('"2 to go through" with two ideas', async () => {
    await setup(['x', 'y']);
    expect(screen.getByText('2 to go through')).toBeTruthy();
  });

  test('a failed save shows "Not saved:" under the capture box and keeps the text', async () => {
    const { service } = await setup();
    jest.spyOn(service, 'createIdea').mockRejectedValue(new Error('disk full'));
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const input = screen.getByPlaceholderText('Capture to Inbox…');
    await fireEvent.changeText(input, 'keep me');
    await fireEvent(input, 'submitEditing');
    await waitFor(() => expect(screen.getByText('Not saved: disk full')).toBeTruthy());
    expect(screen.getByPlaceholderText('Capture to Inbox…').props.value).toBe('keep me');
  });
});

describe('inbox search', () => {
  beforeEach(() => jest.useFakeTimers({ advanceTimers: true }));
  afterEach(() => jest.useRealTimers());

  test('a search stays clearable when the list drops to 6 items', async () => {
    const store = createMemoryStore();
    const service = createNotesService(store, 'pc');
    for (const idea of ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'zzz']) await service.createIdea(idea);
    await render(
      <NotesProvider value={{ store, service }}>
        <NewTaskProvider>
          <InboxScreen />
        </NewTaskProvider>
      </NotesProvider>,
    );
    await waitFor(() => expect(screen.getByLabelText('Search the inbox')).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText('Search the inbox'), 'a1');
    await item('a1', 'Archive');
    await waitFor(() => expect(screen.getByText('Nothing matches.')).toBeTruthy());
    expect(screen.getByLabelText('Search the inbox')).toBeTruthy();
  });
});

describe('inbox, stage 2', () => {
  async function setup() {
    const store = createMemoryStore();
    const service = createNotesService(store, 'pc');
    const records = createRecordService(store);
    await render(
      <NotesProvider value={{ store, service, records }}>
        <NewTaskProvider>
          <InboxScreen />
        </NewTaskProvider>
      </NotesProvider>,
    );
    return { store, service, records };
  }

  test('Make task on a link idea creates a task with source and archives the idea', async () => {
    const { store, service } = await setup();
    await service.createIdea('https://www.a.cz/x\nread later', { url: 'https://www.a.cz/x' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Make task of https://www.a.cz/x' }));
    expect(screen.getByLabelText('Title').props.value).toBe('read later'); // the first line that is not the link
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Read the article');
    await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
    await waitFor(async () => expect(await service.list('inbox')).toHaveLength(0));
    const task = (await store.getAll()).find((r) => r.path.startsWith('tasks/'))!;
    const f = splitFrontmatter(task.content)!.fields;
    expect(f).toMatchObject({ title: 'Read the article', source: 'https://www.a.cz/x' });
    expect(splitFrontmatter(task.content)!.body).toContain('read later');
  });

  test('Move to Kitchen moves the idea to notes/ with project set', async () => {
    const { store, service, records } = await setup();
    const kitchen = await records.create('projects', 'project', 'Kitchen', { name: 'Kitchen', status: 'active' });
    await records.create('projects', 'project', 'Old', { name: 'Old', status: 'done' });
    const idea = await service.createIdea('tiles from Ikea');
    await item('tiles from Ikea', 'Move to a project');
    expect(screen.queryByRole('button', { name: 'Move to Old' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Move to Kitchen' }));
    await waitFor(async () => expect((await store.get(idea.localId))!.path).toBe('notes/tiles-from-ikea.md'));
    expect(splitFrontmatter((await store.get(idea.localId))!.content)!.fields).toMatchObject({ type: 'note', project: kitchen });
  });

  test('a link with no other text is titled "Link from a.cz"', async () => {
    const { service } = await setup();
    await service.createIdea('https://www.a.cz/x', { url: 'https://www.a.cz/x' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Make task of https://www.a.cz/x' }));
    expect(screen.getByLabelText('Title').props.value).toBe('Link from a.cz');
  });

  test('Undo after Make task removes the new task and brings the idea back', async () => {
    const { store, service } = await setup();
    await service.createIdea('call the bank');
    await fireEvent.press(await screen.findByRole('button', { name: 'Make task of call the bank' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
    expect(await screen.findByText('Task created')).toBeTruthy();
    await waitFor(async () => expect((await store.getAll()).filter((r) => !r.deleted && r.path.startsWith('tasks/'))).toHaveLength(1));
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect((await store.getAll()).filter((r) => !r.deleted && r.path.startsWith('tasks/'))).toHaveLength(0));
    await waitFor(async () => expect(await service.list('inbox')).toHaveLength(1));
  });
});
