import { fireEvent, render, screen } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { AreasSection } from '../../src/home/HomeCards';
import AreasTab from '../../app/(tabs)/areas';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useFocusEffect: () => undefined, useRouter: () => ({ push: mockPush }) }));

const wrap = (ui: React.ReactElement) => {
  const store = createMemoryStore();
  return render(<NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>{ui}</NotesProvider>);
};

test('Areas tab: Personal opens /personal, Work opens /work, God opens the stage 6 page', async () => {
  await wrap(<AreasTab />);
  await fireEvent.press(screen.getByText('Personal'));
  expect(mockPush).toHaveBeenLastCalledWith('/personal');
  await fireEvent.press(screen.getByText('Work'));
  expect(mockPush).toHaveBeenLastCalledWith('/work');
  await fireEvent.press(screen.getByText('God'));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/later', params: { title: 'God', stage: '6' } });
  expect(screen.queryByText('Coming in stage 4')).toBeNull();
});

test('Home Areas: Personal card opens /personal', async () => {
  const onOpen = jest.fn();
  await wrap(<AreasSection wide={false} onOpen={onOpen} />);
  await fireEvent.press(screen.getByText('Personal'));
  expect(onOpen).toHaveBeenLastCalledWith('/personal');
});
