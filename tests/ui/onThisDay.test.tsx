const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (h: string) => mockPush(h) }, useFocusEffect: () => undefined }));
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createDayService } from '../../src/days/days';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createNotesService } from '../../src/notes/notesService';
import { createMemoryStore } from '../../src/store';
import { NewTaskProvider } from '../../src/tasks/NewTask';
import { TodayScreen } from '../../src/today/TodayScreen';

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 22, 9, 0) }));
afterEach(() => jest.useRealTimers());

async function open(date = '2026-12-22', seed?: (store: ReturnType<typeof createMemoryStore>) => Promise<unknown>) {
  const store = createMemoryStore();
  await seed?.(store);
  await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>
      <NewTaskProvider>
        <TodayScreen dateKey={date} onGo={() => undefined} />
      </NewTaskProvider>
    </NotesProvider>,
  );
}
const answer = (store: ReturnType<typeof createMemoryStore>) =>
  createDayService(store).update('2026-12-15', (f) => ({ ...f, 'journal-grateful': 'A long walk, first snow.' }));

test('today shows what was written a week ago, and a press opens that day', async () => {
  await open('2026-12-22', answer);
  await waitFor(() => expect(screen.getByText('A long walk, first snow.')).toBeTruthy());
  await fireEvent.press(screen.getByRole('link', { name: /^A week ago, Tue 15 Dec/ }));
  expect(mockPush).toHaveBeenLastCalledWith('/day/2026-12-15');
});

test('no card with nothing to show, nor on another day', async () => {
  await open();
  await waitFor(() => expect(screen.getAllByText('Journal').length).toBeGreaterThan(0));
  expect(screen.queryByTestId('on-this-day')).toBeNull();
});

test('another day keeps to itself', async () => {
  await open('2026-12-20', answer);
  await waitFor(() => expect(screen.getAllByText('Journal').length).toBeGreaterThan(0));
  expect(screen.queryByTestId('on-this-day')).toBeNull();
});

test('a note made that day opens itself', async () => {
  let id = '';
  await open('2026-12-22', async (store) => {
    const service = createNotesService(store, 'pc', () => new Date(2026, 11, 15, 20));
    id = (await service.createNote()).localId;
    await service.saveBody(id, '# Garden plan');
  });
  await waitFor(() => expect(screen.getByText('Garden plan')).toBeTruthy());
  await fireEvent.press(screen.getByRole('link', { name: 'Note: Garden plan' }));
  expect(mockPush).toHaveBeenLastCalledWith(`/note/${id}`);
});
