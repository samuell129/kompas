import { fireEvent, render, screen } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { CalendarCard } from '../../src/home/CalendarCard';

const TODAY = '2026-12-08';

async function setup() {
  const onOpen = jest.fn();
  const store = createMemoryStore();
  await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>
      <CalendarCard todayKey={TODAY} onOpen={onOpen} />
    </NotesProvider>,
  );
  return { onOpen };
}

test('tapping 3 in the calendar opens /day/2026-12-03', async () => {
  const { onOpen } = await setup();
  await fireEvent.press(screen.getByLabelText('Thursday 3 December'));
  expect(onOpen).toHaveBeenCalledWith('/day/2026-12-03');
});

test('the calendar of December 2026 shows weeks 49–53 and 30 Nov, 3 Jan as outside days', async () => {
  await setup();
  expect(screen.getByText('December 2026')).toBeTruthy();
  for (const w of [49, 50, 51, 52, 53]) expect(screen.getByLabelText(`Week ${w}`)).toBeTruthy();
  expect(screen.queryByLabelText('Week 48')).toBeNull();
  expect(screen.getByLabelText('Monday 30 November, other month')).toBeTruthy();
  expect(screen.getByLabelText('Sunday 3 January, other month')).toBeTruthy();
  expect(screen.getByLabelText('Tuesday 8 December, today')).toBeTruthy();
});

test('a week number opens the review of that ISO week and the month name the month review', async () => {
  const { onOpen } = await setup();
  await fireEvent.press(screen.getByLabelText('Week 50'));
  expect(onOpen).toHaveBeenLastCalledWith('/review/2026-W50');
  await fireEvent.press(screen.getByLabelText('Week 53'));
  expect(onOpen).toHaveBeenLastCalledWith('/review/2026-W53');
  await fireEvent.press(screen.getByText('December 2026'));
  expect(onOpen).toHaveBeenLastCalledWith('/review/2026-12');
});

test('› moves the calendar to January 2027', async () => {
  await setup();
  await fireEvent.press(screen.getByRole('button', { name: 'Next month' }));
  expect(screen.getByText('January 2027')).toBeTruthy();
});

test('Last 7 days: a day without a file has an empty ring, nothing under it, and says "no day file"', async () => {
  await setup();
  expect(screen.getByLabelText('Monday 7 December: no day file')).toBeTruthy();
  expect(screen.getByLabelText('Wednesday 2 December: no day file')).toBeTruthy();
  expect(screen.queryByLabelText('Wednesday 9 December: no day file')).toBeNull(); // the strip ends today
  expect(screen.queryByText('–')).toBeNull();
});

test('left open across a month end, the calendar moves to the new month', async () => {
  const onOpen = jest.fn();
  const store = createMemoryStore();
  const view = await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>
      <CalendarCard todayKey="2026-12-31" onOpen={onOpen} />
    </NotesProvider>,
  );
  expect(screen.getByText('December 2026')).toBeTruthy();
  await view.rerender(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>
      <CalendarCard todayKey="2027-01-01" onOpen={onOpen} />
    </NotesProvider>,
  );
  expect(screen.getByText('January 2027')).toBeTruthy();
  expect(screen.getByLabelText(/^Friday 1 January, today, /)).toBeTruthy(); // 1 January is a holiday: its name follows
});
