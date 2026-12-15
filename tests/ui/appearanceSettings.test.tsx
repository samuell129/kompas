import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('../../src/ui/customWall', () => ({ pictureToDataUri: jest.fn(), removeOldFile: jest.fn() }));
import { createMemoryStore } from '../../src/store';
import { AppearanceProvider } from '../../src/ui/appearance';
import { AppearanceSettings } from '../../src/ui/AppearanceSettings';
import { addWall, listWalls } from '../../src/ui/wallGallery';

test('every synced photo can be chosen for light or dark; removing one removes it from both rows', async () => {
  const store = createMemoryStore();
  await addWall(store, 'data:image/jpeg;base64,QQ==');
  await addWall(store, 'data:image/jpeg;base64,Qg==');
  await render(
    <AppearanceProvider store={store}>
      <AppearanceSettings />
    </AppearanceProvider>,
  );
  await waitFor(() => expect(screen.getByLabelText('Your photo 2, dark background')).toBeTruthy());
  expect(screen.getByLabelText('Your photo 1, light background')).toBeTruthy();
  expect(screen.getByText(/sync to your other devices through OneDrive/)).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Your photo 2, dark background'));
  await waitFor(() => expect(screen.getByLabelText('Your photo 2, dark background, selected')).toBeTruthy());
  expect(screen.getByLabelText('Your photo 2, light background')).toBeTruthy(); // light keeps its own choice

  await fireEvent.press(screen.getByText('Remove this photo from all devices'));
  await waitFor(() => expect(screen.queryByLabelText(/Your photo 2/)).toBeNull());
  expect(listWalls(await store.getAll())).toHaveLength(1);
  expect(await store.getMeta('wallDark')).toBe('graphite');
});
