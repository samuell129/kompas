import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { GoalsScreen } from '../../src/goals/GoalsScreen';
import { fieldsOf, withRecords, type Records } from '../tasks/fixtures';

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 12, 0) }));
afterEach(() => jest.useRealTimers());

const opened: string[] = [];
const ui = (area?: string) => <GoalsScreen initialArea={area} onOpenGoal={(id) => opened.push(id)} />;
const add = (r: Records, name: string, f: Record<string, unknown> = {}) =>
  r.create('goals', 'goal', name, { name, year: 2026, status: 'active', ...f });

async function seeded(area?: string) {
  const out = await withRecords(async (r) => {
    await add(r, 'Read 20 books', { area: 'personal', 'kr-01A': '10 books', 'krDone-01A': true, 'kr-01B': '20 books' });
    await add(r, 'Ship v2', { area: 'work', quarter: '2026-Q4', progress: 40 });
    await add(r, 'Learn Greek', { area: 'god', quarter: '2026-Q1', status: 'done' });
    await add(r, 'Old goal', { area: 'personal', year: 2025 });
  }, ui(area));
  await waitFor(() => expect(screen.getByText(area ? 'Read 20 books' : 'Ship v2')).toBeTruthy());
  return out;
}

test('groups by Whole year and quarters, hides empty quarters', async () => {
  await seeded();
  expect(within(screen.getByTestId('goals-year')).getByText('Read 20 books')).toBeTruthy();
  expect(within(screen.getByTestId('goals-Q4')).getByText('Ship v2')).toBeTruthy();
  expect(within(screen.getByTestId('goals-Q1')).getByText('Learn Greek')).toBeTruthy();
  expect(screen.queryByTestId('goals-Q2')).toBeNull();
  expect(screen.queryByText('Old goal')).toBeNull();
  expect(screen.getByLabelText('50 % done')).toBeTruthy(); // 1 of 2 key results
  expect(screen.getByLabelText('40 % done')).toBeTruthy();
  expect(screen.getByText('2 active, 1 done in 2026')).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Goals' })).toBeTruthy();
});

test('the year switcher shows 2025 goals and hides 2026 ones', async () => {
  await seeded();
  await fireEvent.press(screen.getByRole('button', { name: 'Previous year' }));
  expect(await screen.findByText('Old goal')).toBeTruthy();
  expect(screen.queryByText('Ship v2')).toBeNull();
  expect(screen.getAllByText('2025')).toHaveLength(2); // the switcher and the year card
});

test('area chip Work hides a Personal goal', async () => {
  await seeded();
  await fireEvent.press(screen.getByRole('button', { name: 'Work' }));
  expect(screen.getByText('Ship v2')).toBeTruthy();
  expect(screen.queryByText('Read 20 books')).toBeNull();
});

test('opened with initialArea personal shows only Personal goals', async () => {
  await seeded('personal');
  expect(screen.queryByText('Ship v2')).toBeNull();
});

test('New goal creates a goal with the chosen area and this year, then opens it', async () => {
  const { store } = await withRecords(async () => undefined, ui('work'));
  await fireEvent.press(screen.getByRole('button', { name: 'New goal' }));
  await fireEvent.changeText(screen.getByLabelText('Goal name'), 'Hire a designer');
  expect(screen.getByRole('button', { name: 'Work area' }).props.accessibilityState).toMatchObject({ selected: true });
  await fireEvent.press(screen.getByRole('button', { name: 'Create goal' }));
  await waitFor(() => expect(opened.length).toBeGreaterThan(0));
  const f = await fieldsOf(store, opened[opened.length - 1]);
  expect(f).toMatchObject({ type: 'goal', name: 'Hire a designer', area: 'work', year: 2026, status: 'active' });
  expect((await store.getAll()).some((x) => x.path === 'goals/hire-a-designer.md')).toBe(true);
});

test('New goal while browsing 2025 lands in 2025', async () => {
  const { store } = await withRecords(async () => undefined, ui());
  await fireEvent.press(screen.getByRole('button', { name: 'Previous year' }));
  await fireEvent.press(screen.getByRole('button', { name: 'New goal' }));
  await fireEvent.changeText(screen.getByLabelText('Goal name'), 'Look back');
  await fireEvent.press(screen.getByRole('button', { name: 'Create goal' }));
  await waitFor(() => expect(opened.length).toBeGreaterThan(0));
  expect((await fieldsOf(store, opened[opened.length - 1])).year).toBe(2025);
});

test('the year card: average progress of active goals, with active, achieved and overdue counts', async () => {
  await seeded();
  const card = within(screen.getByTestId('goals-summary'));
  expect(card.getByLabelText('45 % done')).toBeTruthy(); // (50 + 40) / 2
  expect(card.getByLabelText('active: 2')).toBeTruthy();
  expect(card.getByLabelText('achieved: 1')).toBeTruthy();
  expect(card.getByLabelText('overdue: 0')).toBeTruthy();
});

test('with no goals: one New goal button, and no 0 % ring', async () => {
  await withRecords(async () => undefined, ui());
  expect(await screen.findByText('No goals for 2026 yet')).toBeTruthy();
  expect(screen.queryByTestId('goals-summary')).toBeNull();
  expect(screen.getAllByRole('button', { name: /goal/i })).toHaveLength(1);
  await fireEvent.press(screen.getByRole('button', { name: 'New goal' }));
  expect(screen.getByLabelText('Goal name')).toBeTruthy();
  expect(screen.queryByTestId('goals-summary')).toBeNull();
});
