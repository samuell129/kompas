// The "+" on the web: the New task dialog may open only after the sheet has gone. A closing Modal gives the
// focus back to "+", and the dialog's Title field would lose it: typing would go nowhere.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { NewButton } from '../../src/ui/NewButton';

const mockSheetThere: boolean[] = [];
const mockNewTask = jest.fn(() => void mockSheetThere.push(!!document.querySelector('[data-testid="new-sheet"]')));
jest.mock('../../src/tasks/NewTask', () => ({ useNewTask: () => mockNewTask }));
jest.mock('../../src/notes/NotesContext', () => ({ useNotesService: () => ({}) }));
jest.mock('@react-native/assets-registry/registry', () => ({ getAssetByID: () => undefined }), { virtual: true });
jest.mock('expo-router', () => ({ router: { push: () => undefined } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaInsetsContext: jest.requireActual('react').createContext(null),
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

test('the sheet is gone when the New task dialog opens, once', async () => {
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  await act(async () => root.render(<NewButton />));
  const press = (label: string) => act(async () => document.querySelector<HTMLElement>(`[aria-label="${label}"]`)!.click());
  await press('New');
  expect(document.querySelector('[data-testid="new-sheet"]')).not.toBeNull();
  await press('Task');
  expect(mockSheetThere).toEqual([false]);
  await act(async () => root.unmount());
  expect(mockNewTask).toHaveBeenCalledTimes(1);
});
