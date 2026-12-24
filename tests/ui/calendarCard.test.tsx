import { fireEvent, render, screen, within } from '@testing-library/react-native';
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

test('the calendar of December 2026 shows 30 Nov and 3 Jan as outside days', async () => {
  await setup();
  expect(screen.getByText('December 2026')).toBeTruthy();
  expect(screen.getByLabelText('Monday 30 November, other month')).toBeTruthy();
  expect(screen.getByLabelText('Sunday 3 January, other month')).toBeTruthy();
  expect(screen.getByLabelText('Tuesday 8 December, today')).toBeTruthy();
});

// Owner, 24 Dec 2026: "remove dots from calendar, add week numbers".
test('each week has its number, which opens its review; 31 December is in week 53 of 2026', async () => {
  const { onOpen } = await setup();
  const weeks = screen.getAllByLabelText(/^Week \d+, open its review$/);
  expect(weeks.map((w) => within(w).getByText(/^\d+$/).props.children)).toEqual([49, 50, 51, 52, 53]);
  await fireEvent.press(weeks[4]);
  expect(onOpen).toHaveBeenLastCalledWith('/review/2026-W53');
  await fireEvent.press(screen.getByRole('button', { name: 'Next month' }));
  await fireEvent.press(screen.getByLabelText('Week 53, open its review'));
  expect(onOpen).toHaveBeenLastCalledWith('/review/2026-W53');
});

test('the month name opens the month review', async () => {
  const { onOpen } = await setup();
  await fireEvent.press(screen.getByText('December 2026'));
  expect(onOpen).toHaveBeenLastCalledWith('/review/2026-12');
});

test('› moves the calendar to January 2027', async () => {
  await setup();
  await fireEvent.press(screen.getByRole('button', { name: 'Next month' }));
  expect(screen.getByText('January 2027')).toBeTruthy();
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
