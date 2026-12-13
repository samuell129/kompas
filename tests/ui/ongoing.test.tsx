import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import OngoingScreen from '../../app/(tabs)/ongoing';
import { addTask, withRecords } from '../tasks/fixtures';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: jest.fn() }) }));

test('Ongoing lists Tasks (N open), Projects (N active) and Goals (N active this year)', async () => {
  await withRecords(
    async (r) => {
      await addTask(r, 'A');
      await addTask(r, 'B');
      await addTask(r, 'C', { status: 'done' });
      await r.create('projects', 'project', 'Kitchen', { name: 'Kitchen', status: 'active' });
      await r.create('goals', 'goal', 'Run', { name: 'Run', status: 'active', year: new Date().getFullYear() });
      await r.create('goals', 'goal', 'Read', { name: 'Read', status: 'active', year: new Date().getFullYear() });
      await r.create('goals', 'goal', 'Old', { name: 'Old', status: 'active', year: 2000 });
      await r.create('goals', 'goal', 'Done', { name: 'Done', status: 'done', year: new Date().getFullYear() });
    },
    <OngoingScreen />,
  );
  await waitFor(() => expect(screen.getByText('2 open')).toBeTruthy());
  expect(screen.getByText('1 active')).toBeTruthy();
  await fireEvent.press(screen.getByText('Tasks'));
  expect(mockPush).toHaveBeenLastCalledWith('/tasks');
  await fireEvent.press(screen.getByText('Projects'));
  expect(mockPush).toHaveBeenLastCalledWith('/projects');
  await fireEvent.press(screen.getByText('Goals'));
  expect(screen.getByText(`2 active in ${new Date().getFullYear()}`)).toBeTruthy();
  expect(mockPush).toHaveBeenLastCalledWith('/goals');
});
