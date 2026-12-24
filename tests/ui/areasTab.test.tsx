import { fireEvent, render, screen } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { NewTaskProvider } from '../../src/tasks/NewTask';
import { AreasRows } from '../../src/home/HomeCards';
import AreasTab from '../../app/(tabs)/areas';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useFocusEffect: () => undefined, useRouter: () => ({ push: mockPush }) }));

const wrap = (ui: React.ReactElement) => {
  const store = createMemoryStore();
  return render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>
      <NewTaskProvider>{ui}</NewTaskProvider>
    </NotesProvider>,
  );
};

test('Areas tab: Personal opens /personal, Work opens /work, and God is not an area', async () => {
  await wrap(<AreasTab />);
  await fireEvent.press(screen.getByText('Personal'));
  expect(mockPush).toHaveBeenLastCalledWith('/personal');
  await fireEvent.press(screen.getByText('Work'));
  expect(mockPush).toHaveBeenLastCalledWith('/work');
  expect(screen.queryByText('God')).toBeNull();
  expect(screen.queryByText('Coming in stage 4')).toBeNull();
});

test('Home Areas: Personal line opens /personal', async () => {
  const onOpen = jest.fn();
  await wrap(<AreasRows onOpen={onOpen} />);
  await fireEvent.press(screen.getByText('Personal'));
  expect(onOpen).toHaveBeenLastCalledWith('/personal');
});
