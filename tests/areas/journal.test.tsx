import { fireEvent, screen, within } from '@testing-library/react-native';
import { JournalScreen } from '../../src/areas/JournalScreen';
import { addDays } from '../../src/days/dates';
import { createDayService } from '../../src/days/days';
import { createReviewService } from '../../src/reviews/reviews';
import { withRecords } from '../tasks/fixtures';

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 13, 12, 0) }));
afterEach(() => jest.useRealTimers());

const onOpen = jest.fn();
const VERSE = '„Na počátku bylo Slovo, to Slovo bylo u Boha, to Slovo byl Bůh. Ono bylo na počátku u Boha.“ Jan 1,1-2';

async function open() {
  return withRecords(
    async (_r, store) => {
      const days = createDayService(store);
      // 16 started days ending yesterday, plus one with only a verse.
      for (let i = 1; i <= 16; i++) await days.update(addDays('2026-12-13', -i), () => ({ 'habit-workout': true }));
      await days.update('2026-12-12', () => ({
        'habit-workout': true,
        'habit-bible': true,
        'habit-journal': true,
        'habit-vitamins': true,
        'habit-learn': true,
        verse: VERSE,
        'journal-happened': 'Grateful for snow',
        'journal-felt': ' ',
        'journal-joy': 'A walk',
      }));
      await days.update('2026-12-13', () => ({ verse: 'only a verse' }));
      await createReviewService(store).update('2026-W49', (f) => ({ ...f, wentWell: 'Good' }));
    },
    <JournalScreen onOpen={onOpen} />,
  );
}

test('Days: today first, then only started days, newest first, 14 until Show all', async () => {
  await open();
  const rows = () => within(screen.getByTestId('journal-days')).getAllByRole('button', { name: /^Open / });
  await screen.findByRole('button', { name: 'Open Saturday 12 December' });
  expect(rows()).toHaveLength(15);
  expect(rows()[0].props.accessibilityLabel).toBe('Open Sunday 13 December');
  expect(rows()[1].props.accessibilityLabel).toBe('Open Saturday 12 December');
  await fireEvent.press(screen.getByRole('button', { name: 'Show all 17 days' }));
  expect(rows()).toHaveLength(17);
});

test('a day line says its habits and whether the journal was written', async () => {
  await open();
  expect(await screen.findByText('5 of 7 habits, journal written')).toBeTruthy();
  expect(screen.getAllByText('1 of 7 habits').length).toBeGreaterThan(0);
});

test('Weeks marks review written only for weeks whose file has text', async () => {
  await open();
  expect(within(await screen.findByTestId('journal-week-2026-W49')).getByText('Review written')).toBeTruthy();
  expect(within(screen.getByTestId('journal-week-2026-W50')).queryByText('Review written')).toBeNull();
  expect(screen.getByTestId('journal-month-2026-07')).toBeTruthy(); // the last 6 months
  expect(screen.queryByTestId('journal-month-2026-06')).toBeNull();
});

test('Today opens /day/<today>; This week opens /review/<this week>', async () => {
  await open();
  await fireEvent.press(await screen.findByRole('button', { name: 'Open Sunday 13 December' }));
  expect(onOpen).toHaveBeenLastCalledWith('/day/2026-12-13');
  await fireEvent.press(screen.getByRole('button', { name: /^This week/ }));
  expect(onOpen).toHaveBeenLastCalledWith('/review/2026-W50');
  await fireEvent.press(screen.getByRole('button', { name: /^This month/ }));
  expect(onOpen).toHaveBeenLastCalledWith('/review/2026-12');
});
