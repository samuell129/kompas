import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { columnAt, DragState, statusForColumn } from '../../src/tasks/drag';
import { TasksScreen } from '../../src/tasks/TasksScreen';
import { addTask, fieldsOf, withRecords } from './fixtures';

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 12, 0) }));
afterEach(() => jest.useRealTimers());

const COLS = [
  { key: 'todo' as const, x: 0, y: 100, width: 200, height: 500 },
  { key: 'active' as const, x: 210, y: 100, width: 200, height: 500 },
  { key: 'waiting' as const, x: 420, y: 100, width: 200, height: 500 },
  { key: 'done' as const, x: 630, y: 100, width: 200, height: 500 },
];

test('columnAt finds the column under the point and null outside', () => {
  expect(columnAt(50, 300, COLS)).toBe('todo');
  expect(columnAt(700, 120, COLS)).toBe('done');
  expect(columnAt(205, 300, COLS)).toBeNull(); // the gap
  expect(columnAt(50, 50, COLS)).toBeNull(); // above
  expect(statusForColumn('active')).toBe('active');
  expect(statusForColumn('todo')).toBe('open');
});

async function board(seed: Parameters<typeof withRecords>[0]) {
  const out = await withRecords(seed, <TasksScreen onOpenTask={jest.fn()} />);
  await fireEvent.press(screen.getByRole('radio', { name: 'Board' }));
  return out;
}
const column = (key: string) => within(screen.getByTestId(`column-${key}`));

test('a waiting task and a blocked open task are both in Waiting, with "Waits for"', async () => {
  await board(async (r) => {
    const parts = await addTask(r, 'Order parts');
    await addTask(r, 'Fit parts', { dependsOn: [parts] });
    await addTask(r, 'Ask Jan', { status: 'waiting' });
    await addTask(r, 'Draft', { status: 'active' });
  });
  await waitFor(() => expect(column('waiting').getByText('Fit parts')).toBeTruthy());
  expect(column('waiting').getByText('Ask Jan')).toBeTruthy();
  expect(column('waiting').getByText('Waits for Order parts')).toBeTruthy();
  expect(column('todo').getByText('Order parts')).toBeTruthy();
  expect(column('active').getByText('Draft')).toBeTruthy();
});

test('Done shows at most 20 tasks from the last 14 days', async () => {
  await board(async (r) => {
    for (let i = 0; i < 22; i++) await addTask(r, `Done ${i}`, { status: 'done', completed: '2026-12-07' });
    await addTask(r, 'Old one', { status: 'done', completed: '2026-11-01' });
  });
  await waitFor(() => expect(column('done').getAllByRole('checkbox')).toHaveLength(20));
  expect(screen.queryByText('Old one')).toBeNull();
});

test('the "Move to Done" action sets status done and completed today', async () => {
  let id = '';
  const { store } = await board(async (r) => {
    id = await addTask(r, 'Order parts');
  });
  const card = await waitFor(() => screen.getByTestId(`card-${id}`));
  expect(card.props.accessibilityActions.map((a: { label: string }) => a.label)).toEqual([
    'Move to In progress',
    'Move to Waiting',
    'Move to Done',
  ]);
  // fireEvent skips it: the card's pan responder declines plain touches, so call the handler.
  await act(async () => card.props.onAccessibilityAction({ nativeEvent: { actionName: 'done' } }));
  await waitFor(async () => expect(await fieldsOf(store, id)).toMatchObject({ status: 'done', completed: '2026-12-08' }));
});

test('the Board/List choice is remembered', async () => {
  await board(async (r) => {
    await addTask(r, 'A');
  });
  expect(screen.getByTestId('column-todo')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'List' }));
  expect(screen.queryByTestId('column-todo')).toBeNull();
});

test('a still hold then lift ends the drag, so page scrolling comes back (final review I-3)', () => {
  const s = new DragState();
  const end = jest.fn();
  s.end = end;
  s.armed = true; // the hold timer fired and lifted the card
  s.active = true;
  s.cancelHold(); // the finger lifted without moving: the pan responder never took over
  expect(end).toHaveBeenCalledTimes(1);
});

test('a lift during a real drag is left to the pan responder', () => {
  const s = new DragState();
  const end = jest.fn();
  s.end = end;
  s.active = true;
  s.granted = true;
  s.cancelHold();
  expect(end).not.toHaveBeenCalled();
});
