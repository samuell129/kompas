// The Areas page (owner's pick A, 24 Dec 2026, docs/mockups/areas): Personal and Work side by side, each with its counts,
// the one thing on top, the next tasks and the projects.
import type { Href } from 'expo-router';
import { fireEvent, screen, within } from '@testing-library/react-native';
import { AreasOverview } from '../../src/areas/AreasOverview';
import { addTask, withRecords, type Records } from '../tasks/fixtures';

const mockSize = { width: 1440 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockSize.width, height: 900, scale: 1, fontScale: 1 }),
}));
jest.mock('expo-router', () => ({ useFocusEffect: () => undefined, router: { push: jest.fn() }, useRouter: () => ({ push: jest.fn() }) }));

beforeEach(() => {
  mockSize.width = 1440;
  jest.useFakeTimers({ now: new Date(2026, 11, 8, 9, 0), doNotFake: ['setTimeout', 'setImmediate', 'queueMicrotask', 'nextTick'] });
});
afterEach(() => jest.useRealTimers());

async function open(seed: (r: Records) => Promise<void> = async () => undefined) {
  const opened: string[] = [];
  await withRecords(seed, <AreasOverview onOpen={(h: Href) => opened.push(String(h))} />);
  return opened;
}
const column = (area: string) => within(screen.getByTestId(`area-${area}`));

test('each area has its counts and opens its page; God is not an area', async () => {
  const opened = await open(async (r) => {
    await addTask(r, 'Pay the electricity', { area: 'personal', due: '2026-12-06' });
    await addTask(r, 'Buy candles', { area: 'personal' });
    await r.create('projects', 'project', 'Kitchen', { name: 'Kitchen', area: 'personal', status: 'active' });
    await addTask(r, 'Read the contract', { area: 'work' });
    await addTask(r, 'Done already', { area: 'work', status: 'done' });
  });
  await fireEvent.press(await screen.findByRole('button', { name: 'Personal, 2 tasks, 1 project' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Work, 1 task' }));
  expect(opened).toEqual(['/personal', '/work']);
  expect(screen.queryByText('God')).toBeNull();
});

test('the late task comes first, four at most, and the rest is one line that opens them all', async () => {
  const opened = await open(async (r) => {
    for (const n of [1, 2, 3, 4, 5]) await addTask(r, `Task ${n}`, { area: 'work', due: `2026-12-1${n}` });
    await addTask(r, 'Late one', { area: 'work', due: '2026-12-01' });
  });
  await screen.findByText('Late one');
  const work = column('work');
  expect(work.getAllByRole('checkbox').map((x) => x.props.accessibilityLabel ?? x.props['aria-label'])).toEqual([
    'Late one',
    'Task 1',
    'Task 2',
    'Task 3',
  ]);
  await fireEvent.press(work.getByRole('button', { name: '+2 more' }));
  expect(opened).toEqual(['/tasks?area=work']);
  expect(column('personal').getByText('No open tasks')).toBeTruthy();
});

test('Personal starts with the daily note, Work with its next deadline', async () => {
  const opened = await open(async (r) => {
    await r.create('projects', 'project', 'Website', { name: 'Website', area: 'work', status: 'active', due: '2026-12-09' });
  });
  await fireEvent.press(await screen.findByRole('button', { name: 'Daily note' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Next deadline' }));
  expect(opened[0]).toBe('/day/2026-12-08');
  expect(opened[1]).toMatch(/^\/project\/.+/);
});

test('on the phone each area is a card with three tasks and no projects', async () => {
  mockSize.width = 390;
  await open(async (r) => {
    for (const n of [1, 2, 3, 4]) await addTask(r, `Task ${n}`, { area: 'work', due: `2026-12-1${n}` });
    await r.create('projects', 'project', 'Website', { name: 'Website', area: 'work', status: 'active' });
  });
  await screen.findByText('Task 1');
  expect(column('work').getAllByText(/^Task \d$/)).toHaveLength(3);
  expect(screen.queryByText('Website')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Daily note' })).toBeNull();
});
