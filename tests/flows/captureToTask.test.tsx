// Phase 6 flow 1 of 4: capture → Inbox → task. A thought typed into the Inbox box lands in the
// Inbox, Make task turns it into a task filled from what it read, the idea leaves the Inbox and the
// task is on Tasks with its day, area and priority.
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { View } from 'react-native';
import InboxScreen from '../../app/(tabs)/inbox';
import { splitFrontmatter } from '../../src/model/note';
import { TasksScreen } from '../../src/tasks/TasksScreen';
import { withRecords } from '../tasks/fixtures';

jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  useRouter: () => ({ push: () => undefined, navigate: () => undefined }),
  useLocalSearchParams: () => ({}),
}));

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 18, 9, 0) }));
afterEach(() => jest.useRealTimers());

test('typed into the Inbox, made into a task, gone from the Inbox, on Tasks with its day, area and priority', async () => {
  const { store } = await withRecords(
    async () => undefined,
    <View>
      <View testID="inbox">
        <InboxScreen />
      </View>
      <View testID="tasks">
        <TasksScreen onOpenTask={() => undefined} />
      </View>
    </View>,
  );
  const inbox = () => within(screen.getByTestId('inbox'));
  const box = inbox().getByPlaceholderText('Capture to Inbox…');
  await fireEvent.changeText(box, 'call Petr zítra #work !high');
  await fireEvent(box, 'submitEditing');
  const make = await inbox().findByRole('button', { name: 'Make task of call Petr zítra #work !high' });

  await fireEvent.press(make);
  expect(screen.getByLabelText('Title').props.value).toBe('call Petr');
  await fireEvent.press(screen.getByRole('button', { name: 'Create' }));

  expect(await screen.findByText('Task created')).toBeTruthy();
  await waitFor(() => expect(inbox().queryByRole('button', { name: /^Make task of call Petr/ })).toBeNull());
  expect(await within(screen.getByTestId('tasks')).findByText('! call Petr')).toBeTruthy();
  const task = (await store.getAll()).find((r) => !r.deleted && r.path.startsWith('tasks/'))!;
  expect(splitFrontmatter(task.content)!.fields).toMatchObject({
    title: 'call Petr',
    planned: '2026-12-19',
    area: 'work',
    priority: 'high',
  });
});
