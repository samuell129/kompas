import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { TasksScreen } from '../../src/tasks/TasksScreen';
import { usePageGroup } from '../../src/ui/pageActions';
import { TaskScreen } from '../../src/tasks/TaskScreen';
import { followDate } from '../../src/tasks/RepeatField';
import { useNewTask } from '../../src/tasks/NewTask';
import { setStatus } from '../../src/tasks/tickTask';
import { splitFrontmatter } from '../../src/model/note';
import { addDays, dayKey, parseKey } from '../../src/days/dates';
import { clearUndo, dismissFailed } from '../../src/ui/notice';
import { NoticeHost } from '../../src/ui/NoticeHost';
import { Text } from 'react-native';
import { addTask, fieldsOf, withRecords, type MemoryStore } from './fixtures';

afterEach(async () => {
  await act(async () => {
    clearUndo();
    dismissFailed();
  });
});

const today = dayKey(new Date());
const weekday = (d: string) => parseKey(d).getDay() || 7;
const tasksIn = async (store: MemoryStore) =>
  (await store.getAll()).filter((r) => !r.deleted && r.path.startsWith('tasks/')).map((r) => splitFrontmatter(r.content)!.fields);

test('the Tasks page: ticking a repeating task says when the next one is, and Undo takes it back', async () => {
  let id = '';
  const { store } = await withRecords(
    async (r) => {
      id = await addTask(r, 'Water the plants', { due: today, repeat: `1 week ${weekday(today)}` });
      await addTask(r, 'Buy tiles', { due: today });
    },
    <>
      <TasksScreen onOpenTask={jest.fn()} />
      <NoticeHost />
    </>,
  );
  await screen.findByText(/^↻ Every \w+day$/);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Water the plants' }));
  await waitFor(() => expect(screen.getByText(/^Done\. Next one: /)).toBeTruthy());
  expect((await tasksIn(store)).filter((f) => f.title === 'Water the plants').map((f) => f.due)).toEqual([today, addDays(today, 7)]);
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(async () => expect(await tasksIn(store)).toHaveLength(2));
  expect((await fieldsOf(store, id)).status).toBe('open');
});

test('the Repeating filter shows only those, and is not there when nothing repeats', async () => {
  const { records } = await withRecords(
    async (r) => {
      await addTask(r, 'Buy tiles', { due: today });
    },
    <TasksScreen onOpenTask={jest.fn()} />,
  );
  await screen.findByText('Buy tiles');
  expect(screen.queryByText('↻ Repeating')).toBeNull();
  await act(async () => void (await addTask(records, 'Water the plants', { due: today, repeat: '1 day' })));
  await fireEvent.press(await screen.findByText('↻ Repeating'));
  expect(screen.queryByText('Buy tiles')).toBeNull();
  expect(screen.getByText('Water the plants')).toBeTruthy();
});

/** Page actions are in the ⋯ menu, outside the page itself. */
function DeleteFromMenu() {
  const del = usePageGroup()?.actions.find((a) => a.label === 'Delete task');
  return del ? (
    <Text accessibilityRole="button" onPress={del.onPress}>
      Delete task
    </Text>
  ) : null;
}

const page = (id: string) => (
  <>
    <DeleteFromMenu />
    <TaskScreen id={id} onBack={jest.fn()} onOpenTask={jest.fn()} onOpenRecord={jest.fn()} />
    <NoticeHost />
  </>
);

test('the task page: choosing a rule on a task without a date gives it one', async () => {
  let id = '';
  const Ui = () => (id ? page(id) : null);
  const { store } = await withRecords(
    async (r) => {
      id = await addTask(r, 'Change sheets');
    },
    <Ui />,
  );
  await fireEvent.press(await screen.findByRole('button', { name: 'Repeats: Never' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Every day' }));
  await waitFor(async () => expect(await fieldsOf(store, id)).toMatchObject({ repeat: '1 day', due: today }));
  await fireEvent.press(screen.getByRole('button', { name: 'Custom' }));
  await waitFor(async () => expect((await fieldsOf(store, id)).repeat).toBe('2 day'));
  await fireEvent.changeText(screen.getByLabelText('Repeat every how many'), '');
  await fireEvent.changeText(screen.getByLabelText('Repeat every how many'), '14');
  await fireEvent.press(screen.getByRole('button', { name: 'The day I finish it' }));
  await waitFor(async () => expect(await fieldsOf(store, id)).toMatchObject({ repeat: '14 day', repeatFrom: 'done' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Repeats never' }));
  await waitFor(async () => expect((await fieldsOf(store, id)).repeat).toBeUndefined());
  expect((await fieldsOf(store, id)).repeatFrom).toBeUndefined();
});

test('the task page: Delete asks, and Only this one moves it to its next date with Undo', async () => {
  let id = '';
  const Ui = () => (id ? page(id) : null);
  const { store } = await withRecords(
    async (r) => {
      id = await addTask(r, 'Change sheets', { due: today, repeat: '1 day', status: 'active' });
    },
    <Ui />,
  );
  await fireEvent.press(await screen.findByRole('button', { name: 'Delete task' }));
  await fireEvent.press(screen.getByRole('button', { name: /^Only this one, next is / }));
  await waitFor(async () => expect(await fieldsOf(store, id)).toMatchObject({ due: addDays(today, 1), status: 'open' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Undo' }));
  await waitFor(async () => expect(await fieldsOf(store, id)).toMatchObject({ due: today, status: 'active' }));
});

test('a new repeating task starts on the first day that fits', async () => {
  const Open = () => {
    const open = useNewTask();
    return <Text onPress={() => open()}>new</Text>;
  };
  const { store } = await withRecords(async () => {}, <Open />);
  await fireEvent.press(await screen.findByText('new'));
  await fireEvent.changeText(screen.getByLabelText('Title'), 'Bins out');
  await fireEvent.press(screen.getByRole('button', { name: 'Every week' }));
  const other = weekday(today) === 7 ? 1 : weekday(today) + 1;
  const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  await fireEvent.press(screen.getByRole('button', { name: names[other - 1] }));
  await fireEvent.press(screen.getByRole('button', { name: names[weekday(today) - 1] }));
  await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
  await waitFor(async () => expect(await tasksIn(store)).toMatchObject([{ repeat: `1 week ${other}`, due: addDays(today, 1) }]));
});

test('a rule made from a date follows it; one with weekdays picked by hand does not', () => {
  expect(followDate('1 week 4', '2026-12-24', '2026-12-25')).toBe('1 week 5');
  expect(followDate('1 week 1,4', '2026-12-24', '2026-12-25')).toBe('1 week 1,4');
  expect(followDate('1 month 31', '2027-01-31', '2027-04-30')).toBe('1 month 30');
  expect(followDate('1 month 31', '2027-01-31', undefined)).toBe('1 month 31');
  expect(followDate(undefined, undefined, '2026-12-25')).toBeUndefined();
});

test('a double tap still says when the next one is', async () => {
  let id = '';
  const { records, store } = await withRecords(
    async (r) => {
      id = await addTask(r, 'Water the plants', { due: today, repeat: '1 day' });
    },
    <NoticeHost />,
  );
  await act(async () => {
    const seen = { id, title: 'Water the plants', status: 'open' as const };
    await Promise.all([
      setStatus(records, seen, 'done', new Date(), { undo: true }),
      setStatus(records, seen, 'done', new Date(), { undo: true }),
    ]);
  });
  expect(screen.getByText(/^Done\. Next one: /)).toBeTruthy();
  expect(await tasksIn(store)).toHaveLength(2);
});
