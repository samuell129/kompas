import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { inWhen, TaskTiles } from '../../src/tasks/TaskTiles';
import { type Task } from '../../src/tasks/task';
import { TasksScreen } from '../../src/tasks/TasksScreen';
import { Split } from '../../src/ui/Sheet';
import { addTask, withRecords } from './fixtures';

const now = new Date(2026, 11, 8, 12, 0); // a Tuesday
beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now }));
afterEach(() => jest.useRealTimers());

const task = (id: string, due?: string) => ({ id, title: id, status: 'open', dependsOn: [], checklist: [], due }) as unknown as Task;
const tasks = [
  task('late', '2026-12-07'),
  task('today', '2026-12-08'),
  task('sunday', '2026-12-13'),
  task('monday', '2026-12-14'),
  task('none'),
];
const names = (when: Parameters<typeof inWhen>[1]) => tasks.filter((t) => inWhen(t, when, now)).map((t) => t.id);

test('overdue, today, this week (with today, without the late ones) and all', () => {
  expect(names('overdue')).toEqual(['late']);
  expect(names('today')).toEqual(['today']);
  expect(names('week')).toEqual(['today', 'sunday']);
  expect(names('all')).toHaveLength(5);
});

test('a counter says its number and is one choice of a group', async () => {
  const onChange = jest.fn();
  await render(<TaskTiles tasks={tasks} now={now} when="all" onChange={onChange} />);
  expect(screen.getByRole('radio', { name: 'All: 5' }).props.accessibilityState).toMatchObject({ checked: true });
  await fireEvent.press(screen.getByRole('radio', { name: 'Overdue: 1' }));
  expect(onChange).toHaveBeenCalledWith('overdue');
});

test('in the list column a counter leaves only its tasks, and the open task is marked', async () => {
  let id = '';
  const Ui = () => <Split selected={id} list={<TasksScreen onOpenTask={() => undefined} />} detail={null} />;
  await withRecords(
    async (r) => {
      id = await addTask(r, 'Call plumber', { due: '2026-12-08' });
      await addTask(r, 'Pay invoice', { due: '2026-12-07' });
    },
    <Ui />,
  );
  expect(await screen.findByText('Pay invoice')).toBeTruthy();
  expect(within(screen.getByTestId('open-row')).getByText('Call plumber')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Overdue: 1' }));
  expect(screen.queryByText('Call plumber')).toBeNull();
  expect(screen.getByText('Pay invoice')).toBeTruthy();
});
