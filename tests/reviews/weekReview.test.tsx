import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { createDayService } from '../../src/days/days';
import { parseNote } from '../../src/model/note';
import { ReviewScreen } from '../../src/reviews/ReviewScreen';
import { createSettingsService, DEFAULT_SETTINGS } from '../../src/settings/sharedSettings';
import { addTask, withRecords } from '../tasks/fixtures';

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 13, 12, 0) }));
afterEach(() => jest.useRealTimers());

const onOpen = jest.fn();
const ALL = ['workout', 'bible', 'journal', 'vitamins', 'learn', 'selfcare', 'family'];
const ticks = (ids: string[]) => Object.fromEntries(ids.map((id) => [`habit-${id}`, true]));

async function open(key = '2026-W50') {
  const out = await withRecords(
    async (r, store) => {
      const days = createDayService(store);
      await days.update('2026-12-07', () => ticks(['workout'])); // 14 %
      await days.update('2026-12-08', () => ticks(['workout', 'bible'])); // 29 %
      await days.update('2026-12-09', () => ticks(ALL)); // 100 %
      await days.update('2026-12-10', () => ({ verse: 'only a verse' })); // not started
      await addTask(r, 'Buy tiles', { due: '2026-12-10' });
      await addTask(r, 'Paint walls', { status: 'done', completed: '2026-12-09' });
      await addTask(r, 'Old chore', { status: 'done', completed: '2026-12-02' });
      await addTask(r, 'Next week thing', { due: '2026-12-15' });
    },
    <ReviewScreen periodKey={key} onOpen={onOpen} onBack={jest.fn()} />,
  );
  return out;
}
const reviewFile = async (store: Awaited<ReturnType<typeof open>>['store'], key: string) =>
  (await store.getAll()).find((x) => !x.deleted && x.path === `reviews/${key}.md`);

test('3 started days and 4 missing: the missing columns show – and the ring shows the average of the 3 (Review Focus 3)', async () => {
  await open();
  expect(await screen.findByText('Week 50')).toBeTruthy();
  expect(screen.getByText('7 December – 13 December 2026')).toBeTruthy();
  expect(screen.getByLabelText('48 % done')).toBeTruthy(); // (14 + 29 + 100) / 3
  expect(screen.getByLabelText('Work out, Monday 7 December: done')).toBeTruthy();
  expect(screen.getByLabelText('Bible, Monday 7 December: not done')).toBeTruthy();
  expect(screen.getByLabelText('Work out, Thursday 10 December: no day file')).toBeTruthy();
  expect(screen.getByLabelText('Work out, Sunday 13 December: no day file')).toBeTruthy();
});

test('typing in Co se povedlo writes wentWell to reviews/2026-W50.md; opening alone writes nothing', async () => {
  const { store } = await open();
  await screen.findByText('Co se povedlo');
  expect(screen.getByText('Co bylo těžké')).toBeTruthy();
  expect(screen.getByText('Za co jsem vděčný')).toBeTruthy();
  expect(await reviewFile(store, '2026-W50')).toBeUndefined();
  await fireEvent.changeText(screen.getByLabelText('Co se povedlo'), 'Ran three times');
  await waitFor(async () => expect(await reviewFile(store, '2026-W50')).toBeTruthy(), { timeout: 3000 });
  const r = await reviewFile(store, '2026-W50');
  expect(parseNote(r!.content)).toMatchObject({ type: 'review', extra: { wentWell: 'Ran three times' } });
});

test('Fokus na příští týden: add and tick an item', async () => {
  const { store } = await open();
  await fireEvent.press(await screen.findByRole('button', { name: 'Add item' }));
  await fireEvent.changeText(await screen.findByLabelText('Add to Fokus na příští týden'), 'Sleep by 23:00');
  await fireEvent(screen.getByLabelText('Add to Fokus na příští týden'), 'submitEditing');
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Sleep by 23:00' }));
  await screen.findByRole('checkbox', { name: 'Sleep by 23:00', checked: true });
  const f = parseNote((await reviewFile(store, '2026-W50'))!.content).extra;
  const key = Object.keys(f)
    .find((k) => k.startsWith('focus-'))!
    .slice('focus-'.length);
  expect(f).toMatchObject({ [`focus-${key}`]: 'Sleep by 23:00', [`focusDone-${key}`]: true });
});

test('‹ and › move to 2026-W49 and 2026-W51', async () => {
  await open();
  await fireEvent.press(await screen.findByRole('button', { name: 'Previous' }));
  expect(await screen.findByText('Week 49')).toBeTruthy();
  expect(screen.getByText('30 November – 6 December 2026')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(await screen.findByText('Week 51')).toBeTruthy();
});

test('tasks due this week and done this week are listed; a task done last week is not', async () => {
  await open();
  const tasks = within(await screen.findByTestId('review-tasks'));
  expect(tasks.getByText('Buy tiles')).toBeTruthy();
  expect(tasks.getByText('Paint walls')).toBeTruthy();
  expect(tasks.queryByText('Old chore')).toBeNull();
  expect(tasks.queryByText('Next week thing')).toBeNull();
});

test('/review/2026-W99 says Not a review period', async () => {
  await withRecords(async () => undefined, <ReviewScreen periodKey="2026-W99" onOpen={onOpen} onBack={jest.fn()} />);
  expect(await screen.findByText('Not a review period')).toBeTruthy();
});

test('Overview: the habit ring with tasks done, open and overdue, as in the plugin', async () => {
  await open();
  const card = within(await screen.findByTestId('review-overview'));
  expect(card.getByLabelText('48 % done')).toBeTruthy();
  expect(card.getByLabelText('Tasks done: 1')).toBeTruthy(); // Paint walls
  expect(card.getByLabelText('Open: 1')).toBeTruthy(); // Buy tiles
  expect(card.getByLabelText('Overdue: 1')).toBeTruthy(); // Buy tiles, due 10 Dec
  expect(card.getByLabelText('Events: –')).toBeTruthy(); // calendar not live in tests
});

test('a habit added on Wednesday counts from Wednesday', async () => {
  await withRecords(
    async (_r, store) => {
      const read = { id: 'read', name: 'Read', icon: '⭐', color: '#123456', from: '2026-12-09' };
      await createSettingsService(store).update({ habits: [...DEFAULT_SETTINGS.habits, read] });
      const days = createDayService(store);
      await days.update('2026-12-07', () => ticks(ALL));
      await days.update('2026-12-09', () => ticks([...ALL, 'read']));
    },
    <ReviewScreen periodKey="2026-W50" onOpen={onOpen} onBack={jest.fn()} />,
  );
  expect(await screen.findByText('1/5')).toBeTruthy(); // Wednesday to Sunday
  expect(screen.getByText('8/8')).toBeTruthy();
  expect(screen.getByLabelText('100 % done')).toBeTruthy();
  expect(screen.getByLabelText('Read, Monday 7 December: not added yet')).toBeTruthy();
});
