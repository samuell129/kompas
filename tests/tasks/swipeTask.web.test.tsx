// A task swiped away in the List view on the phone: Done or deleted, and Undo brings it back as it was.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { splitFrontmatter } from '../../src/model/note';
import { createRecordService } from '../../src/records/records';
import { NewTaskProvider } from '../../src/tasks/NewTask';
import { TasksScreen } from '../../src/tasks/TasksScreen';
import { clearUndo, dismissFailed } from '../../src/ui/notice';
import { NoticeHost } from '../../src/ui/NoticeHost';
import type { SwipeAction } from '../../src/ui/SwipeRow';

jest.mock('@react-native/assets-registry/registry', () => ({ getAssetByID: () => undefined }), { virtual: true });
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaInsetsContext: jest.requireActual('react').createContext(null),
}));
jest.mock('../../src/auth', () => ({ auth: {} }));
// The pull itself is tested in swipeRow.web.test; here only what each side does.
const mockSwipe: Record<string, { right: SwipeAction; left: SwipeAction }> = {};
jest.mock('../../src/ui/SwipeRow', () => ({
  SwipeRow: ({ right, left, children }: { right: SwipeAction; left: SwipeAction; children: { props: { task: { title: string } } } }) => {
    mockSwipe[children.props.task.title] = { right, left };
    return children;
  },
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const store = { now: createMemoryStore() };
const tick = (ms = 60) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const press = async (name: string) => {
  const el = [...document.querySelectorAll<HTMLElement>('[role=button],button')].find((x) => (x.getAttribute('aria-label') ?? x.textContent) === name);
  if (!el) throw new Error(`No button ${name}`);
  await act(async () => el.click());
  await tick();
};
const live = async (title: string) =>
  (await store.now.getAll()).filter((r) => !r.deleted).map((r) => splitFrontmatter(r.content)!.fields).filter((f) => f.title === title);

beforeEach(async () => {
  Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(document.documentElement, 'clientWidth', { value: 390, configurable: true });
  window.matchMedia = (() => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined })) as never;
  store.now = createMemoryStore();
  const records = createRecordService(store.now);
  await records.create('tasks', 'task', 'Pay invoice', { title: 'Pay invoice', status: 'waiting', 'file-a': { name: 'a.pdf', path: 'files/tasks/x/a.pdf' } });
  await records.create('tasks', 'task', 'Water plants', { title: 'Water plants', status: 'open', due: '2099-01-05', repeat: '7 day' });
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () =>
    root.render(
      <NotesProvider value={{ store: store.now, service: createNotesService(store.now, 'pc'), records }}>
        <NewTaskProvider>
          <TasksScreen onOpenTask={() => undefined} />
          <NoticeHost />
        </NewTaskProvider>
      </NotesProvider>,
    ),
  );
  await tick(150);
});
afterEach(async () => {
  await act(async () => {
    clearUndo();
    dismissFailed();
    root.unmount();
  });
  document.body.innerHTML = '';
});

test('right is Done; Undo gives back the status it had', async () => {
  await act(async () => void (await mockSwipe['Pay invoice'].right.run()));
  expect((await live('Pay invoice'))[0].status).toBe('done');
  await tick();
  await press('Undo');
  expect((await live('Pay invoice'))[0].status).toBe('waiting');
});

test('left deletes; Undo brings the task back, and its files wait for that', async () => {
  await act(async () => void (await mockSwipe['Pay invoice'].left.run()));
  expect(await live('Pay invoice')).toEqual([]);
  const owed = JSON.parse((await store.now.getMeta('owedFolders'))!);
  expect(owed[0].after).toBeGreaterThan(Date.now() + 8000);
  await tick();
  await press('Undo');
  expect((await live('Pay invoice'))[0]).toMatchObject({ status: 'waiting', 'file-a': { name: 'a.pdf', path: 'files/tasks/x/a.pdf' } });
});

test('a repeating task asks first: only this one, or all', async () => {
  const { left } = mockSwipe['Water plants'];
  expect(left.asks).toBe(true);
  await act(async () => void (await left.run()));
  await tick();
  expect(await live('Water plants')).toHaveLength(1);
  await press('Cancel');
  await act(async () => void (await left.run()));
  await tick();
  await press(
    [...document.querySelectorAll('[role=button],button')].map((x) => x.textContent ?? '').find((x) => x.startsWith('Only this one'))!,
  );
  expect((await live('Water plants'))[0].due).not.toBe('2099-01-05');
  await act(async () => void (await mockSwipe['Water plants'].left.run()));
  await tick();
  await press('Delete and stop repeating');
  expect(await live('Water plants')).toEqual([]);
});
