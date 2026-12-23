import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { TasksScreen } from '../../src/tasks/TasksScreen';
import { deviceStorage } from '../../src/ui/deviceStorage';
import { addTask, fieldsOf, withRecords } from './fixtures';

// The List was chosen on this device (By area, the first view, has its own file).
beforeEach(() => {
  deviceStorage.set('kompas.flag.tasks.view.chosen', '1');
  jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 12, 0) });
});
afterEach(() => {
  deviceStorage.set('kompas.flag.tasks.view.chosen', null);
  jest.useRealTimers();
});

const onOpen = jest.fn();

async function seeded() {
  let ids: Record<string, string> = {};
  const out = await withRecords(
    async (r) => {
      const kitchen = await r.create('projects', 'project', 'Kitchen', { name: 'Kitchen', status: 'active', area: 'personal' });
      const site = await r.create('projects', 'project', 'Website', { name: 'Website', status: 'active', area: 'work' });
      ids = {
        kitchen,
        site,
        late: await addTask(r, 'Pay invoice', { due: '2026-12-07', area: 'work', project: site, priority: 'high' }),
        today: await addTask(r, 'Call plumber', { due: '2026-12-08', area: 'personal', project: kitchen }),
        week: await addTask(r, 'Buy tiles', { due: '2026-12-12', area: 'personal', project: kitchen }),
        later: await addTask(r, 'Paint walls', { due: '2026-12-20', area: 'personal' }),
        none: await addTask(r, 'Read manual', { area: 'work' }),
        done: await addTask(r, 'Measure room', { status: 'done', completed: '2026-12-07', area: 'personal' }),
      };
    },
    <TasksScreen onOpenTask={onOpen} />,
  );
  await waitFor(() => expect(screen.getByText('! Pay invoice')).toBeTruthy());
  return { ...out, ids };
}

const group = (name: string) => within(screen.getByTestId(`group-${name}`));

test('one facts line in the header counts a fixture of tasks (the four tiles are gone, phase 2)', async () => {
  await seeded();
  expect(screen.getByText('5 open, 1 overdue, 3 due this week, 1 done this week')).toBeTruthy();
  expect(screen.queryByLabelText('Open: 5')).toBeNull();
  expect(screen.getByRole('button', { name: 'New task' })).toBeTruthy();
});

test('List view groups tasks under Overdue, Today, This week, Later, No date', async () => {
  await seeded();
  expect(group('overdue').getByText('! Pay invoice')).toBeTruthy();
  expect(group('today').getByText('Call plumber')).toBeTruthy();
  expect(group('week').getByText('Buy tiles')).toBeTruthy();
  expect(group('later').getByText('Paint walls')).toBeTruthy();
  expect(group('nodate').getByText('Read manual')).toBeTruthy();
  expect(screen.queryByText('Measure room')).toBeNull(); // folded
  await fireEvent.press(screen.getByRole('button', { name: 'Done in the last two weeks (1)' }));
  expect(screen.getByText('Measure room')).toBeTruthy();
});

test('the Work chip shows only work tasks; the project, priority and text filters narrow the list', async () => {
  await seeded();
  await fireEvent.press(screen.getByRole('button', { name: 'Work' }));
  expect(screen.queryByText('Call plumber')).toBeNull();
  expect(screen.getByText('Read manual')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Any priority ▾' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'High' }));
  expect(screen.queryByText('Read manual')).toBeNull();
  expect(screen.getByText('! Pay invoice')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'All areas' }));
  await fireEvent.press(screen.getByRole('button', { name: 'High ▾' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Any priority' }));
  expect(screen.queryByRole('button', { name: 'Show only Kitchen' })).toBeNull(); // projects hide in the list
  await fireEvent.press(screen.getByRole('button', { name: 'All projects ▾' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Show only Kitchen' }));
  expect(screen.getByRole('button', { name: 'Kitchen ▾', selected: true })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Show only Kitchen' })).toBeNull();
  expect(screen.getByText('Buy tiles')).toBeTruthy();
  expect(screen.queryByText('Paint walls')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Search tasks'), 'tiles');
  expect(screen.queryByText('Call plumber')).toBeNull();
  expect(screen.getByText('Buy tiles')).toBeTruthy();
});

test('ticking a task in the list marks it done with completed today and moves it to the folded done group', async () => {
  const { store, ids } = await seeded();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Call plumber' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Done in the last two weeks (2)' })).toBeTruthy());
  expect(await fieldsOf(store, ids.today)).toMatchObject({ status: 'done', completed: '2026-12-08' });
});

test('a row shows its project and opens the task', async () => {
  const { ids } = await seeded();
  expect(group('today').getByText(/Kitchen/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Open Call plumber' }));
  expect(onOpen).toHaveBeenCalledWith(ids.today);
});

test('Quick tasks and To buy cards are at the bottom', async () => {
  await seeded();
  expect(screen.getByTestId('list-quick-tasks')).toBeTruthy();
  expect(screen.getByTestId('list-to-buy')).toBeTruthy();
});

test('a conflict copy of a task is not listed as a second task (final review I-7)', async () => {
  await withRecords(
    async (r) => {
      const id = await addTask(r, 'Order parts', { due: '2026-12-10' });
      await addTask(r, 'Order parts', { due: '2026-12-10', conflictOf: id });
    },
    <TasksScreen onOpenTask={onOpen} />,
  );
  await waitFor(() => expect(screen.getAllByText('Order parts')).toHaveLength(1));
  expect(screen.getByText('1 open')).toBeTruthy();
});

test('a project filter is cleared when that project is no longer active', async () => {
  const { records, ids } = await seeded();
  await fireEvent.press(screen.getByRole('button', { name: 'All projects ▾' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Show only Kitchen' }));
  expect(screen.queryByText('! Pay invoice')).toBeNull();
  await records.update(ids.kitchen, (f) => ({ ...f, status: 'done' }));
  await waitFor(() => expect(screen.getByText('! Pay invoice')).toBeTruthy());
  expect(screen.getByRole('button', { name: 'All projects ▾', selected: false })).toBeTruthy();
});

test('opens with the Personal chip selected when initialArea is personal', async () => {
  await withRecords(
    async (r) => {
      await addTask(r, 'Call plumber', { area: 'personal' });
      await addTask(r, 'Send invoice', { area: 'work' });
    },
    <TasksScreen onOpenTask={onOpen} initialArea="personal" />,
  );
  expect(await screen.findByText('Call plumber')).toBeTruthy();
  expect(screen.queryByText('Send invoice')).toBeNull();
  expect(screen.getByRole('button', { name: 'Personal' }).props.accessibilityState).toMatchObject({ selected: true });
  await fireEvent.press(screen.getByRole('button', { name: 'All areas' }));
  expect(screen.getByText('Send invoice')).toBeTruthy();
});

test('an unknown initialArea on Tasks shows All', async () => {
  await withRecords(
    async (r) => {
      await addTask(r, 'Send invoice', { area: 'work' });
    },
    <TasksScreen onOpenTask={onOpen} initialArea="nope" />,
  );
  expect(await screen.findByText('Send invoice')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'All areas' }).props.accessibilityState).toMatchObject({ selected: true });
});

test('All but Work hides only work tasks', async () => {
  await withRecords(
    async (r) => {
      await addTask(r, 'Call plumber', { area: 'personal' });
      await addTask(r, 'Send invoice', { area: 'work' });
      await addTask(r, 'Read manual');
    },
    <TasksScreen onOpenTask={onOpen} />,
  );
  expect(await screen.findByText('Send invoice')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'All but Work' }));
  expect(screen.queryByText('Send invoice')).toBeNull();
  expect(screen.getByText('Call plumber')).toBeTruthy();
  expect(screen.getByText('Read manual')).toBeTruthy();
});
