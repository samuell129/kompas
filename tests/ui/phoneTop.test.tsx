// Option A for the phone (owner, 23 Dec 2026; docs/mockups/phone-tops): the top of a page keeps its title and
// one row; the round "+" by the bar makes the page's own things; rare actions are under a round menu button.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { CalendarScreen } from '../../src/calendar/CalendarScreen';
import { FoodScreen } from '../../src/collections/FoodScreen';
import { TasksScreen } from '../../src/tasks/TasksScreen';
import { PhoneBar } from '../../src/ui/GlassTabBar';
import { PageHeader } from '../../src/ui/PageHeader';
import { PhoneTopSlot, usePhonePage } from '../../src/ui/phoneTop';
import { addTask, withRecords } from '../tasks/fixtures';

const mockPush = jest.fn();
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: (h: string) => mockPush(h) },
  useFocusEffect: () => undefined,
  useRouter: () => ({ navigate: jest.fn(), push: (h: string) => mockPush(h) }),
}));
jest.mock('../../src/ui/useWindowSize', () => ({
  ...jest.requireActual<object>('../../src/ui/useWindowSize'),
  useWindowSize: () => ({ width: 390, height: 800, scale: 1, fontScale: 1 }),
}));

/** A page with the phone's bar under it, as PcFrame draws it. */
function Phone({ children }: { children: ReactNode }) {
  const page = usePhonePage(false);
  return (
    <>
      <PhoneTopSlot.Provider value={page.slot}>{children}</PhoneTopSlot.Provider>
      <PhoneBar items={[]} made={page.made} />
    </>
  );
}
const show = (ui: ReactNode, seed: Parameters<typeof withRecords>[0] = async () => undefined) => withRecords(seed, <Phone>{ui}</Phone>);
const button = (name: string) => screen.queryByRole('button', { name });
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

const [onRecipe, onHome, onRandom, onDaily] = [jest.fn(), jest.fn(), jest.fn(), jest.fn()];
const header = (
  <PageHeader
    title="Food"
    action={{ label: 'New recipe', onPress: onRecipe, phone: { in: 'new', name: 'Recipe', icon: ['restaurant', 'fork.knife'] } }}
    links={[
      { label: 'Home', onPress: onHome, phone: { in: 'none' } },
      { label: 'Random recipe', onPress: onRandom, phone: { in: 'menu', icon: ['shuffle', 'shuffle'] } },
      { label: 'Daily note', onPress: onDaily, phone: { in: 'top', icon: ['today', 'calendar'] } },
    ]}
  />
);

beforeEach(() => jest.clearAllMocks());

test('the "+" offers what the page makes first, then Task, Event and Note', async () => {
  await show(header);
  expect(button('New recipe')).toBeNull();
  expect(button('Home')).toBeNull();
  await press('New');
  const names = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
  expect(names.slice(names.indexOf('Recipe'))).toEqual(['Recipe', 'Task', 'Event', 'Note', 'Cancel']);
  await press('Recipe');
  expect(onRecipe).toHaveBeenCalledTimes(1);
  expect(button('Cancel')).toBeNull();
});

test('rare actions are under the round menu button, which closes on a choice', async () => {
  await show(header);
  expect(screen.queryByRole('menuitem', { name: 'Random recipe' })).toBeNull();
  await press('More for Food');
  await fireEvent.press(screen.getByRole('menuitem', { name: 'Random recipe' }));
  expect(onRandom).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('menuitem', { name: 'Random recipe' })).toBeNull();
  await press('Daily note');
  expect(onDaily).toHaveBeenCalledTimes(1);
});

test('a menu that hangs from the buttons by the back button lies over the title, so its items can be tapped', async () => {
  // The title is see-through: raised as high as the menu, it took every tap on it.
  const slot = { pill: true } as never;
  await withRecords(async () => undefined, <PhoneTopSlot.Provider value={slot}>{header}</PhoneTopSlot.Provider>);
  await press('More for Food');
  const level = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style).zIndex;
  expect(level('phone-top')).toBe(60);
  expect(level('phone-title')).toBeUndefined();
});

test('a page can take a general one away: a locked private folder offers no note', async () => {
  const note = {
    label: 'Note',
    onPress: onRecipe,
    off: true,
    phone: { in: 'new', name: 'Note', icon: ['description', 'doc.text'] },
  } as const;
  await show(
    <PageHeader title="Important" links={[{ ...note, icon: undefined, phone: { ...note.phone, icon: ['description', 'doc.text'] } }]} />,
  );
  await press('New');
  expect(button('Task')).toBeTruthy();
  expect(button('Note')).toBeNull();
});

test('a page with nothing rare has no menu button', async () => {
  await show(
    <PageHeader
      title="Books"
      action={{ label: 'New book', onPress: onRecipe, phone: { in: 'new', name: 'Book', icon: ['menu_book', 'book'] } }}
    />,
  );
  expect(button('More for Books')).toBeNull();
});

test('without the phone bar (the PC) every button stays in the header', async () => {
  await render(header);
  for (const name of ['New recipe', 'Home', 'Random recipe', 'Daily note']) expect(button(name)).toBeTruthy();
  expect(button('More for Food')).toBeNull();
});

test('the "+" on Tasks makes the page\'s own task, once in the list; the search opens from its button', async () => {
  await show(
    <TasksScreen initialArea="work" onOpenTask={() => undefined} />,
    async (r) => void (await addTask(r, 'Pay invoice', { area: 'work' })),
  );
  await screen.findByText('Pay invoice');
  expect(button('New task')).toBeNull();
  expect(screen.getByRole('button', { name: 'By area ▾' })).toBeTruthy();
  expect(screen.queryByLabelText('Search tasks')).toBeNull();
  await press('Search');
  await fireEvent.changeText(screen.getByLabelText('Search tasks'), 'zzz');
  expect(screen.queryByText('Pay invoice')).toBeNull();
  // Closing the field shows every task again: no filter that cannot be seen.
  await press('Search');
  expect(screen.getByText('Pay invoice')).toBeTruthy();
  await press('New');
  expect(screen.getAllByRole('button', { name: 'Task' })).toHaveLength(1);
  await press('Task');
  // The dialog's own Work, over the page's filter.
  expect(screen.getAllByRole('button', { name: 'Work' }).at(-1)).toBeSelected();
});

test('Food: Recipe and Tip in the "+", Categories in the menu', async () => {
  await show(<FoodScreen onOpen={() => undefined} />);
  await press('New');
  expect(button('Recipe')).toBeTruthy();
  expect(button('Tip')).toBeTruthy();
  await press('Cancel');
  await press('More for Food');
  expect(screen.getByRole('menuitem', { name: 'Categories' })).toBeTruthy();
});

test('Calendar: the month without its year in the title, the year under it, and the "+" makes an event on the chosen day', async () => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 12, 0) });
  const onNewEvent = jest.fn();
  await show(<CalendarScreen onOpenTask={() => undefined} onOpenEvent={() => undefined} onNewEvent={onNewEvent} />);
  expect(await screen.findByRole('header', { name: 'December' })).toBeTruthy();
  expect(screen.getByText('2026, week 50')).toBeTruthy();
  await press('New');
  expect(screen.getAllByRole('button', { name: 'Event' })).toHaveLength(1);
  await press('Event');
  await waitFor(() => expect(onNewEvent).toHaveBeenCalledWith('2026-12-08'));
  jest.useRealTimers();
});
