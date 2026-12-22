import type { ComponentProps } from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GlassTabBar, PhoneBar } from '../../src/ui/GlassTabBar';
import { dayKey } from '../../src/days/dates';
import { PageScroll } from '../../src/ui/PageScroll';
import { UndoToast } from '../../src/ui/UndoToast';
import { withRecords } from '../tasks/fixtures';

let mockWidth = 390;
let mockKeyboard = 0;
const mockPush = jest.fn();
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => ({ router: { navigate: jest.fn(), push: (h: string) => mockPush(h) } }));
jest.mock('../../src/ui/useWindowSize', () => ({
  ...jest.requireActual<object>('../../src/ui/useWindowSize'),
  useWindowSize: () => ({ width: mockWidth, height: 800, scale: 1, fontScale: 1 }),
}));
jest.mock('../../src/ui/keyboardInset', () => ({
  ...jest.requireActual<object>('../../src/ui/keyboardInset'),
  useKeyboardInset: () => mockKeyboard,
}));

const PAGES = ['index', 'personal', 'work', 'collections', 'calendar'];
const items = (on: string) => PAGES.map((name) => ({ key: name, name, label: name, focused: name === on, onPress: () => undefined }));
const show = (on = 'index') =>
  withRecords(async () => undefined, <PhoneBar items={items(on)} />);
const openSheet = async () => fireEvent.press(await screen.findByRole('button', { name: 'New' }));

beforeEach(() => {
  mockWidth = 390;
  mockKeyboard = 0;
  mockPush.mockClear();
});

test('"+" sits beside the five tabs and opens Task, Event and Note', async () => {
  await show();
  expect(screen.getAllByRole('link')).toHaveLength(5);
  expect(screen.getByTestId('phone-tab-bar')).toHaveStyle({ flexDirection: 'row' });
  expect(screen.queryByRole('button', { name: 'Event' })).toBeNull();
  await openSheet();
  for (const name of ['Task', 'Event', 'Note']) expect(screen.getByRole('button', { name })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('button', { name: 'Event' })).toBeNull();
  expect(mockPush).not.toHaveBeenCalled();
});

test('Task opens the New task dialog, and the made task opens', async () => {
  await show();
  await openSheet();
  await fireEvent.press(screen.getByRole('button', { name: 'Task' }));
  expect(screen.queryByRole('button', { name: 'Event' })).toBeNull(); // one sheet at a time
  await fireEvent.changeText(screen.getByLabelText('Title'), 'Buy paint');
  await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith(expect.stringMatching(/^\/task\/.+/)));
});

test.each([
  ['work', 'Work'],
  ['personal', 'Personal'],
])('on %s the new task is already in that area, as with the page’s own button', async (page, area) => {
  await show(page);
  await openSheet();
  await fireEvent.press(screen.getByRole('button', { name: 'Task' }));
  expect(screen.getByRole('button', { name: area })).toBeSelected();
});

test('Event opens a new event today', async () => {
  await show();
  await openSheet();
  await fireEvent.press(screen.getByRole('button', { name: 'Event' }));
  expect(mockPush).toHaveBeenCalledWith(`/event/new?date=${dayKey(new Date())}`);
});

test('Note makes one note and opens it', async () => {
  const { store } = await show();
  await openSheet();
  await fireEvent.press(screen.getByRole('button', { name: 'Note' }));
  await waitFor(() => expect(mockPush).toHaveBeenCalledTimes(1));
  const notes = await store.getAll();
  expect(notes).toHaveLength(1);
  expect(mockPush).toHaveBeenCalledWith(`/note/${notes[0].localId}`);
});

test('hidden while the keyboard is open; the tabs keep their width', async () => {
  mockKeyboard = 300;
  await show();
  expect(screen.queryByRole('button', { name: 'New' })).toBeNull();
  expect(screen.getAllByRole('link')).toHaveLength(5);
  expect(StyleSheet.flatten(screen.getByTestId('new-place', { includeHiddenElements: true }).props.style)).toMatchObject({ width: 62 });
});

test('on the narrowest phone "+" sits above the bar', async () => {
  mockWidth = 320;
  await show();
  expect(screen.getByTestId('phone-tab-bar')).toHaveStyle({ flexDirection: 'column-reverse' });
});

test.each([
  [390, 110, 120],
  [320, 180, 190],
])('at %i px the Undo message and the foot of a page clear the "+"', async (width, bottom, foot) => {
  mockWidth = width;
  await render(
    <>
      <PageScroll testID="page" contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        <Text>last row</Text>
      </PageScroll>
      <UndoToast message="Deleted" onUndo={() => undefined} onDone={() => undefined} />
    </>,
  );
  expect(screen.getByTestId('undo-toast')).toHaveStyle({ bottom });
  expect(StyleSheet.flatten(screen.getByTestId('page').props.contentContainerStyle)).toMatchObject({ paddingBottom: foot });
});

test('the PC strip has no "+"', async () => {
  const state = { index: 0, routes: [] };
  await render(<GlassTabBar {...({ state, descriptors: {}, emitter: {}, navigateToTab: () => undefined } as unknown as ComponentProps<typeof GlassTabBar>)} wide />);
  expect(screen.queryByRole('button', { name: 'New' })).toBeNull();
  await act(async () => undefined);
});
