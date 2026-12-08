import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createDayService } from '../../src/days/days';
import { TodayScreen } from '../../src/today/TodayScreen';

const TODAY = '2026-12-08';

function Harness({ start }: { start: string }) {
  const [key, setKey] = useState(start);
  return <TodayScreen dateKey={key} onGo={setKey} />;
}

async function setup(start = TODAY) {
  const store = createMemoryStore();
  const view = await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>
      <Harness start={start} />
    </NotesProvider>,
  );
  return { store, view, days: createDayService(store) };
}

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 9, 0) }));
afterEach(() => jest.useRealTimers());

test('a day without a file says "not started yet" and opening it creates no file', async () => {
  const { store, view } = await setup();
  expect(screen.getByText(/Tuesday 8 December · today · not started yet/)).toBeTruthy();
  await view.unmount();
  await jest.advanceTimersByTimeAsync(500);
  expect(await store.getAll()).toHaveLength(0);
});

test('ticking Bible and typing "J 3" saves habit-bible and how-bible', async () => {
  const { days } = await setup();
  await fireEvent.press(screen.getAllByRole('checkbox', { name: 'Bible' })[0]);
  await fireEvent.changeText(screen.getByLabelText('Text I read'), 'J 3');
  await jest.advanceTimersByTimeAsync(500);
  expect((await days.get(TODAY))!.fields).toEqual({ 'habit-bible': true, 'how-bible': 'J 3' });
});

test('Weight "80,5" or "80.5" saves weight: 80.5; clearing it deletes the field', async () => {
  const { days } = await setup();
  await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '80,5');
  await jest.advanceTimersByTimeAsync(500);
  expect((await days.get(TODAY))!.fields).toEqual({ weight: 80.5 });

  await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '80.5');
  await jest.advanceTimersByTimeAsync(500);
  expect((await days.get(TODAY))!.fields).toEqual({ weight: 80.5 });

  await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '');
  await jest.advanceTimersByTimeAsync(500);
  expect((await days.get(TODAY))!.fields).toEqual({});
});

test('typing in a journal answer and leaving the screen at once still saves it', async () => {
  const { days, view } = await setup();
  await fireEvent.changeText(screen.getByLabelText(/Za co jsem vděčný/), 'rodina');
  await view.unmount();
  await jest.advanceTimersByTimeAsync(10);
  expect((await days.get(TODAY))!.fields).toEqual({ 'journal-grateful': 'rodina' });
});

test('‹ and › move one day; Today returns to today', async () => {
  await setup();
  await fireEvent.press(screen.getByRole('button', { name: 'Previous day' }));
  expect(screen.getByText(/Monday 7 December/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Next day' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Next day' }));
  expect(screen.getByText(/Wednesday 9 December/)).toBeTruthy();
  expect(screen.queryByText(/· today/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Today' }));
  expect(screen.getByText(/Tuesday 8 December · today/)).toBeTruthy();
});

test('vitamins show "2 of 9" after ticking two', async () => {
  const { days } = await setup();
  expect(screen.getByText('0 of 9')).toBeTruthy();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Vitamin D' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Železo' }));
  await waitFor(() => expect(screen.getByText('2 of 9')).toBeTruthy());
  expect((await days.get(TODAY))!.fields).toEqual({ 'vitamin-vitamin-d': true, 'vitamin-zelezo': true });
});

test('a habit card shows its "how" label inside the text box, not as a line above it', async () => {
  await setup();
  expect(screen.queryByText('Text I read')).toBeNull();
  expect(screen.getByPlaceholderText('Text I read')).toBeTruthy();
  expect(screen.queryByText('How I completed it')).toBeNull();
  expect(screen.getAllByPlaceholderText('How I completed it').length).toBeGreaterThan(0);
});
