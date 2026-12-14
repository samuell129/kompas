// The Fitness pane in Settings: the weekly goal and the training words (plan Task 8).
import { act, fireEvent, screen } from '@testing-library/react-native';
import { FitnessEditor } from '../../src/settings/ListEditor';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { withRecords } from '../tasks/fixtures';

test('the weekly goal steps between 0 and 14 and a new training word is saved', async () => {
  const { store } = await withRecords(async () => undefined, <FitnessEditor />);
  expect(screen.getByLabelText('Weekly goal: not set')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Fewer workouts a week' }));
  await fireEvent.press(screen.getByRole('button', { name: 'More workouts a week' }));
  await fireEvent.press(screen.getByRole('button', { name: 'More workouts a week' }));
  await act(async () => undefined);
  expect(screen.getByLabelText('Weekly goal: 2 workouts')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('New training word'), 'box');
  await fireEvent.press(screen.getByRole('button', { name: 'Add word' }));
  await act(async () => undefined);
  const saved = await createSettingsService(store).get();
  expect(saved.workoutWeeklyGoal).toBe(2);
  expect(saved.trainingWords).toEqual(['gym', 'workout', 'běh', 'plavání', 'jóga', 'box']);
});
