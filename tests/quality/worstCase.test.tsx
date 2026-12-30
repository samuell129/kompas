// Phase 6 (docs/mockups/quality-pass.png): the main screens fed the worst data: a 120-character
// name, an unbreakable address, a one-letter name, emoji, empty fields, 500 notes, nothing at all.
// Layout itself is checked in the browser; these pin what must hold everywhere: nothing crashes,
// nothing is blank, and a long name never grows without end.
import { render, screen, waitFor } from '@testing-library/react-native';
import NotesScreen from '../../app/(tabs)/notes';
import InboxScreen from '../../app/(tabs)/inbox';
import { NewTaskProvider } from '../../src/tasks/NewTask';
import { BooksScreen } from '../../src/collections/BooksScreen';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createNotesService } from '../../src/notes/notesService';
import { createMemoryStore } from '../../src/store';
import { TasksScreen } from '../../src/tasks/TasksScreen';
import { addTask, withRecords } from '../tasks/fixtures';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), setParams: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => undefined,
  Link: ({ children }: { children: unknown }) => children,
}));

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 18, 9, 0) }));
afterEach(() => jest.useRealTimers());

const LONG = 'Zavolat panu Novákovi kvůli přestavbě kuchyně a objednat nové spotřebiče do konce ledna, nejlépe s dopravou 🏠🔧';
const UNBREAKABLE = 'jan.novak.velmi.dlouha.adresa.bez.mezer@nejakafirma-s-dlouhym-nazvem.example.cz';

/** The nearest Text that holds the string, and its line limit. */
const lineLimit = (text: string): number | undefined => {
  // The words of a task are a Text of their own (the line through them) inside the row's.
  for (let el: ReturnType<typeof screen.getByText> | null = screen.getByText(text); el; el = el.parent)
    if (el.props.numberOfLines) return el.props.numberOfLines as number;
  return undefined;
};

describe('Tasks', () => {
  test('a long, an unbreakable, a one-letter and an empty task name all show; long ones stop at two lines', async () => {
    await withRecords(
      async (r) => {
        await addTask(r, LONG);
        await addTask(r, UNBREAKABLE);
        await addTask(r, 'A');
        await addTask(r, '');
        await addTask(r, '   ');
      },
      <TasksScreen onOpenTask={() => undefined} />,
    );
    expect(await screen.findByText(LONG)).toBeTruthy();
    expect(lineLimit(LONG)).toBeLessThanOrEqual(2);
    expect(lineLimit(UNBREAKABLE)).toBeLessThanOrEqual(2);
    expect(screen.getByText('A')).toBeTruthy();
    expect(screen.getAllByText('Untitled task')).toHaveLength(2); // empty, and spaces only
  });
});

describe('Books', () => {
  test('a book with no author, no cover and a one-letter name, and one with a very long name', async () => {
    await withRecords(
      async (r) => {
        await r.create('books', 'book', 'X', { name: 'X', status: 'reading' });
        await r.create('books', 'book', LONG, { name: LONG, status: 'reading', author: UNBREAKABLE });
      },
      <BooksScreen onOpen={() => undefined} />,
    );
    expect(await screen.findByText('X')).toBeTruthy();
    expect(lineLimit(LONG)).toBeLessThanOrEqual(2);
  });
});

describe('Notes', () => {
  test('500 notes: the list opens and shows the newest; an empty note is Untitled', async () => {
    const store = createMemoryStore();
    const service = createNotesService(store, 'pc');
    for (let i = 0; i < 500; i++) {
      const r = await service.createNote();
      await service.saveBody(r.localId, i === 499 ? '' : `# Note ${i} ${i % 7 === 0 ? LONG : ''}`);
    }
    const started = Date.now();
    await render(
      <NotesProvider value={{ store, service }}>
        <NotesScreen />
      </NotesProvider>,
    );
    await waitFor(() => expect(screen.getAllByText('Untitled').length).toBeGreaterThan(0));
    expect(Date.now() - started).toBeLessThan(5000);
  });
});

describe('Inbox', () => {
  test('a link with a very long, unbreakable address and a long idea stay within their lines', async () => {
    const store = createMemoryStore();
    const service = createNotesService(store, 'pc');
    const url = 'https://' + 'a-very-long-subdomain-without-any-spaces-at-all.'.repeat(3) + 'example.com/' + 'x'.repeat(120);
    await service.createIdea(url, { url });
    await service.createIdea(LONG + ' ' + UNBREAKABLE + ' ' + LONG);
    await render(
      <NotesProvider value={{ store, service }}>
        <NewTaskProvider>
          <InboxScreen />
        </NewTaskProvider>
      </NotesProvider>,
    );
    expect(await screen.findByText(url)).toBeTruthy();
    expect(lineLimit(url)).toBe(1);
    const domain = screen.getByText(/^a-very-long-subdomain/);
    expect(domain.props.numberOfLines).toBe(1);
    expect(lineLimit(LONG + ' ' + UNBREAKABLE + ' ' + LONG)).toBeLessThanOrEqual(3);
  });
});
