// The phone layout of the habit tracker, the daily note and the week and month notes (owner,
// 2026-12-14): cards grow with their content, rings and grids fit 375 px, header buttons wrap.
import { StyleSheet } from 'react-native';
import { render, screen, within } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { HabitsScreen, weekRingSize } from '../../src/habits/HabitsScreen';
import { ReviewScreen } from '../../src/reviews/ReviewScreen';
import { TodayScreen } from '../../src/today/TodayScreen';
import { withRecords } from '../tasks/fixtures';

let mockWidth = 375;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 812, scale: 3, fontScale: 1 }),
}));

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 9, 0) });
  mockWidth = 375;
});
afterEach(() => jest.useRealTimers());

const styleOf = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style) ?? {};

async function habits() {
  const store = createMemoryStore();
  await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>
      <HabitsScreen onOpenDay={() => undefined} />
    </NotesProvider>,
  );
}

test('phone: the habit cards grow with their content instead of sharing a fixed height', async () => {
  await habits();
  for (const id of ['habits-today', 'habits-week', 'habits-month', 'habits-year']) expect(styleOf(id).flex).toBeUndefined();
});

test('a day in the year is at least 24 px to press, with no gap to miss (13 px was too small for a finger)', async () => {
  await habits();
  const day = StyleSheet.flatten(within(screen.getByTestId('habits-year')).getByLabelText(/^Tuesday 8 December: /).props.style);
  expect(day.width).toBeGreaterThanOrEqual(24);
  expect(day.height).toBeGreaterThanOrEqual(24);
});

test('PC: the habit cards still fill their column', async () => {
  mockWidth = 1200;
  await habits();
  expect(styleOf('habits-today').flex).toBe(1);
  expect(styleOf('habits-week').flex).toBe(1);
});

test('the seven week rings fit the phone and a small PC window, and are 92 px on a wide one', () => {
  expect(weekRingSize(375) * 7).toBeLessThanOrEqual(375 - 64);
  expect(weekRingSize(320)).toBeGreaterThanOrEqual(28);
  // Two thirds of what the strip and the page's edges leave, less the card's padding.
  for (const w of [861, 960, 1200]) expect(weekRingSize(w) * 7).toBeLessThanOrEqual(((w - 220) * 2) / 3 - 36);
  expect(weekRingSize(1440)).toBe(92);
});

test('the daily note and the week and month notes: header buttons wrap inside the screen width', async () => {
  for (const key of ['2026-W50', '2026-12']) {
    const { view } = await withRecords(async () => undefined, <ReviewScreen periodKey={key} onOpen={jest.fn()} onBack={jest.fn()} />);
    expect(styleOf('review-nav')).toMatchObject({ flexWrap: 'wrap', flexShrink: 1, maxWidth: '100%' });
    await view.unmount();
  }
  await withRecords(async () => undefined, <TodayScreen dateKey="2026-12-08" onGo={jest.fn()} onNav={jest.fn()} />);
  expect(styleOf('day-nav')).toMatchObject({ flexWrap: 'wrap', flexShrink: 1, maxWidth: '100%' });
});

test('the week note: habit names give way so the seven day columns fit the phone', async () => {
  await withRecords(async () => undefined, <ReviewScreen periodKey="2026-W50" onOpen={jest.fn()} onBack={jest.fn()} />);
  const name = StyleSheet.flatten(screen.getAllByTestId('week-habit-name')[0].props.style);
  expect(name).toMatchObject({ flexShrink: 1 });
  expect(name.width).toBeUndefined();
});
