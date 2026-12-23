// Tasks "By area" (A3 Gallery, step 5): the groups, their order, and which view a device opens with.
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { areaColumns, tasksByArea } from '../../src/tasks/areaGroups';
import type { Task } from '../../src/tasks/task';
import { TasksScreen } from '../../src/tasks/TasksScreen';
import { deviceStorage } from '../../src/ui/deviceStorage';
import { addTask, withRecords } from './fixtures';

const task = (title: string, more: Partial<Task> = {}) => ({ id: title, title, status: 'open', priority: 'normal', ...more }) as Task;
const titles = (list: Task[]) => list.map((x) => x.title);

describe('groups', () => {
  test('each area with something in it, and tasks without an area at the end', () => {
    const groups = tasksByArea([task('a'), task('b', { area: 'work' }), task('c', { area: 'personal' }), task('d', { area: 'gone-area' })]);
    expect(groups.map((g) => [g.name, titles(g.tasks)])).toEqual([
      ['Personal', ['c']],
      ['Work', ['b']],
      ['No area', ['a', 'd']], // an area Kompas does not know: the task is not lost
    ]);
    expect(tasksByArea([])).toEqual([]);
  });

  test('by date, then time, then priority, then name; no date comes last', () => {
    const [g] = tasksByArea([
      task('no date', { priority: 'high' }),
      task('day, low', { due: '2026-12-08', priority: 'low' }),
      task('day, high', { due: '2026-12-08', priority: 'high' }),
      task('Žaluzie', { due: '2026-12-08' }),
      task('čaj', { due: '2026-12-08' }),
      task('at 15:00', { due: '2026-12-08 15:00' }),
      task('at 9:00', { planned: '2026-12-08 09:00' }),
      task('late', { due: '2026-12-01' }),
      task('due counts, not planned', { due: '2026-12-10', planned: '2026-12-02' }),
    ]);
    expect(titles(g.tasks)).toEqual([
      'late',
      'at 9:00',
      'at 15:00',
      'day, high',
      'čaj',
      'Žaluzie',
      'day, low',
      'due counts, not planned',
      'no date',
    ]);
  });

  test('two columns: a third group goes under the shorter one; one group has the whole width', () => {
    const groups = (p: number, w: number, n: number) =>
      tasksByArea([
        ...Array.from({ length: p }, (_, i) => task(`p${i}`, { area: 'personal' })),
        ...Array.from({ length: w }, (_, i) => task(`w${i}`, { area: 'work' })),
        ...Array.from({ length: n }, (_, i) => task(`n${i}`)),
      ]);
    const names = (cols: ReturnType<typeof areaColumns>) => cols.map((c) => c.map((g) => g.name));
    expect(names(areaColumns(groups(8, 2, 1), true))).toEqual([['Personal'], ['Work', 'No area']]);
    expect(names(areaColumns(groups(1, 6, 1), true))).toEqual([['Personal', 'No area'], ['Work']]);
    expect(names(areaColumns(groups(8, 2, 1), false))).toEqual([['Personal', 'Work', 'No area']]);
    expect(names(areaColumns(groups(3, 0, 0), true))).toEqual([['Personal']]);
    expect(areaColumns([], true)).toEqual([]);
  });
});

describe('the view', () => {
  const FLAGS = ['chosen', 'board', 'area'].map((x) => `kompas.flag.tasks.view.${x}`);
  const forget = () => FLAGS.forEach((k) => deviceStorage.set(k, null));
  beforeEach(() => {
    forget();
    jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 12, 0) });
  });
  afterEach(() => {
    forget();
    jest.useRealTimers();
  });
  const show = async (initialArea?: string) => {
    await withRecords(
      async (r) => {
        await addTask(r, 'Call plumber', { area: 'personal', due: '2026-12-08' });
        await addTask(r, 'Pay invoice', { area: 'work', due: '2026-12-07' });
        await addTask(r, 'Read manual');
        await addTask(r, 'Measure room', { status: 'done', completed: '2026-12-07', area: 'personal' });
      },
      <TasksScreen onOpenTask={() => undefined} initialArea={initialArea} />,
    );
    await waitFor(() =>
      expect(screen.getAllByText('Pay invoice').length + screen.queryAllByText('Call plumber').length).toBeGreaterThan(0),
    );
  };

  test('nothing chosen yet: By area, each group with its count, and the done tasks folded', async () => {
    await show();
    const personal = within(screen.getByTestId('area-personal'));
    expect(personal.getByText('1')).toBeTruthy();
    expect(personal.getByText('Call plumber')).toBeTruthy();
    expect(within(screen.getByTestId('area-none')).getByText('Read manual')).toBeTruthy();
    expect(screen.queryByText('Measure room')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Done in the last two weeks (1)' }));
    expect(screen.getByText('Measure room')).toBeTruthy();
  });

  test.each([
    ['List', '0', 'group-overdue'],
    ['Board', '1', 'column-todo'],
  ])('%s chosen before this version stays', async (_name, board, id) => {
    deviceStorage.set(FLAGS[0], '1');
    if (board === '1') deviceStorage.set(FLAGS[1], '1');
    await show();
    expect(screen.getByTestId(id)).toBeTruthy();
    expect(screen.queryByTestId('area-personal')).toBeNull();
  });

  test('a view is remembered, also By area after another', async () => {
    await show();
    await fireEvent.press(screen.getByText('Board'));
    expect(screen.getByTestId('column-todo')).toBeTruthy();
    expect(FLAGS.map((k) => deviceStorage.get(k))).toEqual(['1', '1', null]);
    await fireEvent.press(screen.getByText('By area'));
    expect(screen.getByTestId('area-work')).toBeTruthy();
    expect(FLAGS.map((k) => deviceStorage.get(k))).toEqual(['1', null, '1']);
  });

  test('a filter leaves only its groups; one that hides everything says so', async () => {
    await show();
    await fireEvent.press(screen.getByRole('button', { name: 'All but Work' }));
    expect(screen.queryByTestId('area-work')).toBeNull();
    expect(screen.getByTestId('area-none')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Search tasks'), 'nothing like this');
    expect(screen.getByText('No open tasks match these filters')).toBeTruthy();
  });
});
