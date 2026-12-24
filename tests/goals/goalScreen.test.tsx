import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { GoalScreen } from '../../src/goals/GoalScreen';
import { addTask, fieldsOf, withRecords } from '../tasks/fixtures';

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 13, 12, 0) }));
afterEach(() => jest.useRealTimers());

const nav = { onBack: jest.fn(), onOpenTask: jest.fn(), onOpenProject: jest.fn() };

async function openGoal(fields: Record<string, unknown> = {}) {
  let id = '';
  const res = await withRecords(
    async (r) => {
      id = await r.create('goals', 'goal', 'Run a marathon', {
        name: 'Run a marathon',
        area: 'personal',
        year: 2026,
        status: 'active',
        ...fields,
      });
      await addTask(r, 'Buy shoes', { area: 'personal', due: '2026-12-20' });
      await addTask(r, 'Send invoice', { area: 'work', due: '2026-12-20' });
      await r.create('projects', 'project', 'Garden', { name: 'Garden', status: 'active', area: 'personal' });
    },
    <Wrapper get={() => <GoalScreen id={id} {...nav} />} />,
  );
  await screen.findByDisplayValue('Run a marathon');
  return { ...res, id };
}
function Wrapper({ get }: { get: () => React.ReactElement }) {
  return get();
}

test('ticking a key result updates the progress shown', async () => {
  const { store, id } = await openGoal({ 'kr-01A': '10 km', 'kr-01B': 'Half marathon' });
  expect(screen.getByLabelText('0 % done')).toBeTruthy();
  await fireEvent.press(screen.getByRole('checkbox', { name: '10 km' }));
  expect(await screen.findByLabelText('50 % done')).toBeTruthy();
  expect((await fieldsOf(store, id))['krDone-01A']).toBe(true);
  expect(screen.queryByRole('button', { name: 'Progress 60 %' })).toBeNull(); // key results decide
});

test('adding a key result writes a kr- field', async () => {
  const { store, id } = await openGoal();
  await fireEvent.press(screen.getByRole('button', { name: 'New key result' }));
  await fireEvent.changeText(screen.getByLabelText('Add a key result'), '5 km');
  await fireEvent(screen.getByLabelText('Add a key result'), 'submitEditing');
  expect(await screen.findByRole('checkbox', { name: '5 km' })).toBeTruthy();
  const f = await fieldsOf(store, id);
  expect(Object.entries(f).find(([k]) => k.startsWith('kr-'))?.[1]).toBe('5 km');
});

test('with no key results, tapping the 60 % segment writes progress 60', async () => {
  const { store, id } = await openGoal();
  await fireEvent.press(screen.getByRole('button', { name: 'Progress 60 %' }));
  await waitFor(async () => expect((await fieldsOf(store, id)).progress).toBe(60));
  expect(await screen.findByLabelText('60 % done')).toBeTruthy();
  // Tapped again it takes the step back, so 0 % is reachable too.
  await fireEvent.press(screen.getByRole('button', { name: 'Progress 60 %' }));
  await waitFor(async () => expect((await fieldsOf(store, id)).progress).toBe(50));
});

test('status Done writes achieved = today and shows it; Active removes it', async () => {
  const { store, id } = await openGoal();
  await fireEvent.press(screen.getByRole('button', { name: 'Status: Active' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Done' }));
  await waitFor(async () => expect((await fieldsOf(store, id)).achieved).toBe('2026-12-13'));
  await fireEvent.press(await screen.findByRole('button', { name: 'Achieved: Today' }));
  expect(screen.getByDisplayValue('2026-12-13')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Active' }));
  await waitFor(async () => expect((await fieldsOf(store, id)).achieved).toBeUndefined());
  expect((await fieldsOf(store, id)).status).toBe('active');
});

test('quarter Q4 writes quarter 2026-Q4; Whole year removes the field', async () => {
  const { store, id } = await openGoal();
  await fireEvent.press(screen.getByRole('button', { name: 'Period: 2026, whole year' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Q4' }));
  await waitFor(async () => expect((await fieldsOf(store, id)).quarter).toBe('2026-Q4'));
  await fireEvent.press(screen.getByRole('button', { name: 'Next year' }));
  await waitFor(async () => expect(await fieldsOf(store, id)).toMatchObject({ year: 2027, quarter: '2027-Q4' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Whole year' }));
  await waitFor(async () => expect((await fieldsOf(store, id)).quarter).toBeUndefined());
});

test('removing a key result can be undone within the toast', async () => {
  const { store, id } = await openGoal({ 'kr-01A': '10 km' });
  await fireEvent.press(screen.getByRole('button', { name: 'Remove 10 km' }));
  expect(screen.getByText('10 km removed')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Undo removing 10 km' }));
  await act(async () => {
    await new Promise((r) => setTimeout(r, 5200));
  });
  expect((await fieldsOf(store, id))['kr-01A']).toBe('10 km');
  expect(screen.getByRole('checkbox', { name: '10 km' })).toBeTruthy();
});

test("the goal lists its area's open tasks due this year and its active projects", async () => {
  await openGoal();
  expect(screen.getByText('Buy shoes')).toBeTruthy();
  expect(screen.queryByText('Send invoice')).toBeNull();
  expect(screen.getByText('Garden')).toBeTruthy();
});

test('a missing goal shows the MissingRecord message', async () => {
  await withRecords(async () => undefined, <GoalScreen id="nope" {...nav} />);
  expect(await screen.findByText(/goal/i)).toBeTruthy();
  expect(screen.queryByLabelText('Name')).toBeNull();
});
