import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { WorkScreen } from '../../src/areas/WorkScreen';
import { addTask, fieldsOf, withRecords } from '../tasks/fixtures';

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 13, 8, 0) }));
afterEach(() => jest.useRealTimers());

const onOpen = jest.fn();

async function open() {
  let ids: Record<string, string> = {};
  const out = await withRecords(
    async (r) => {
      ids = {
        invoice: await addTask(r, 'Send invoice', { area: 'work', due: '2026-12-10' }),
        report: await addTask(r, 'Write report', { area: 'work', due: '2026-12-16', priority: 'high' }),
        someday: await addTask(r, 'Tidy desk', { area: 'work' }),
        plumber: await addTask(r, 'Call plumber', { area: 'personal', due: '2026-12-10' }),
      };
      await r.create('projects', 'project', 'Website', { name: 'Website', status: 'active', area: 'work', due: '2027-01-31' });
      await r.create('projects', 'project', 'Garden', { name: 'Garden', status: 'active', area: 'personal' });
      await r.create('projects', 'project', 'Old site', { name: 'Old site', status: 'done', area: 'work' });
    },
    <WorkScreen onOpen={onOpen} />,
  );
  await screen.findByText('Send invoice');
  return { ...out, ids };
}

test('Work counts and lists only Work projects and tasks', async () => {
  await open();
  expect(screen.getByRole('button', { name: 'Tasks, 1 overdue, 3' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Projects, 1' })).toBeTruthy();
  const boxes = within(screen.getByTestId('work-tasks')).getAllByRole('checkbox');
  expect(boxes.map((x) => String(x.props.accessibilityLabel))).toEqual([
    expect.stringContaining('Send invoice'), // the late one first
    expect.stringContaining('Tidy desk'),
    expect.stringContaining('Write report'),
  ]);
  expect(screen.getAllByText('Website').length).toBeGreaterThan(0);
  expect(screen.queryByText('Garden')).toBeNull();
  expect(screen.queryByText('Old site')).toBeNull();
  expect(screen.queryByText('Call plumber')).toBeNull();
  expect(screen.queryByText(/offer|order|contact/i)).toBeNull();
});

test('a high-priority task has the orange "!" here too', async () => {
  await open();
  expect(screen.getAllByLabelText('High priority')).toHaveLength(1);
});

test('ticking a task on Work marks it done', async () => {
  const { store, ids } = await open();
  await fireEvent.press(screen.getByRole('checkbox', { name: /Send invoice/ }));
  await waitFor(async () => expect((await fieldsOf(store, ids.invoice)).status).toBe('done'));
});

test('Work header, next deadline and next-up tasks (owner draft, 2026-12-14)', async () => {
  await open();
  expect(screen.getByRole('button', { name: 'Daily note' })).toBeTruthy();
  // The date is the tile's value, so a long name can not push it out.
  const deadline = within(screen.getByRole('button', { name: 'Next deadline' }));
  expect(deadline.getByText(/^31 Jan/)).toBeTruthy();
  expect(deadline.getByText('Website')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Goals, None yet' })).toBeTruthy();
  expect(screen.getAllByRole('button', { name: 'New task' }).length).toBeGreaterThan(0);
});
