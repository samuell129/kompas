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
        report: await addTask(r, 'Write report', { area: 'work', due: '2026-12-16' }),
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
  expect(screen.getByLabelText('Active projects: 1')).toBeTruthy();
  expect(screen.getByLabelText('Open tasks: 3')).toBeTruthy();
  expect(screen.getByLabelText('Overdue: 1')).toBeTruthy();
  expect(within(screen.getByTestId('group-overdue')).getByText('Send invoice')).toBeTruthy();
  expect(within(screen.getByTestId('group-nodate')).getByText('Tidy desk')).toBeTruthy();
  expect(screen.getByText('Website')).toBeTruthy();
  expect(screen.queryByText('Garden')).toBeNull();
  expect(screen.queryByText('Old site')).toBeNull();
  expect(screen.queryByText('Call plumber')).toBeNull();
  expect(screen.queryByText(/offer|order|contact/i)).toBeNull();
});

test('ticking a task on Work marks it done', async () => {
  const { store, ids } = await open();
  await fireEvent.press(screen.getByRole('checkbox', { name: /Send invoice/ }));
  await waitFor(async () => expect((await fieldsOf(store, ids.invoice)).status).toBe('done'));
});

test('Work header, next deadline and next-up tasks (owner draft, 2026-12-14)', async () => {
  await open();
  expect(screen.getByText('0 goals · 3 open tasks · 1 project')).toBeTruthy();
  expect(screen.getByText('Website · 31 Jan')).toBeTruthy();
  expect(screen.getByText('No goals for 2026 yet. Start in', { exact: false })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'New task' })).toBeTruthy();
});
