// Phase 6 flow 4 of 4: delete → Undo. A task deleted from its page and brought back with Undo is
// the same task: every field and its checklist, still on Tasks.
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Text, View } from 'react-native';
import { usePageGroup } from '../../src/ui/pageActions';
import { TaskScreen } from '../../src/tasks/TaskScreen';
import { TasksScreen } from '../../src/tasks/TasksScreen';
import { fieldsOf, withRecords } from '../tasks/fixtures';

jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  useRouter: () => ({ push: () => undefined, navigate: () => undefined, back: () => undefined }),
  useLocalSearchParams: () => ({}),
}));

/** The page's ⋯ menu stands outside the page itself. */
function DeleteFromMenu() {
  const del = usePageGroup()?.actions.find((a) => a.label === 'Delete task');
  return del ? (
    <Text accessibilityRole="button" onPress={del.onPress}>
      Delete task
    </Text>
  ) : null;
}

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 18, 9, 0) }));
afterEach(() => jest.useRealTimers());

test('deleted, then Undo: the same task, every field and its checklist, still on Tasks after the Undo time', async () => {
  let id = '';
  const nav = { onBack: jest.fn(), onOpenTask: jest.fn(), onOpenRecord: jest.fn() };
  const fields = { title: 'Order parts', status: 'open', priority: 'high', area: 'work', planned: '2026-12-21' };
  const body = '- [ ] Hinges\n- [x] Screws\n\nAsk for the 35 mm ones.';
  const Pages = () => (
    <View>
      <View testID="tasks">
        <TasksScreen onOpenTask={() => undefined} />
      </View>
      <DeleteFromMenu />
      {id ? <TaskScreen id={id} {...nav} /> : null}
    </View>
  );
  const { store, records } = await withRecords(
    async (r) => {
      id = await r.create('tasks', 'task', 'Order parts', fields, body);
    },
    <Pages />,
  );
  const before = (await store.getAll()).find((r) => !r.deleted && r.path.startsWith('tasks/'))!.content;

  await fireEvent.press(screen.getByRole('button', { name: 'Delete task' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await act(async () => jest.advanceTimersByTime(6000));

  expect(await fieldsOf(store, id)).toMatchObject(fields);
  expect((await store.getAll()).find((r) => !r.deleted && r.path.startsWith('tasks/'))!.content).toBe(before);
  expect(within(screen.getByTestId('tasks')).getByText('! Order parts')).toBeTruthy();
  expect(nav.onBack).not.toHaveBeenCalled();
  void records;
});
