import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(async () => ({
    canceled: false,
    assets: [{ uri: 'file:///picked.jpg', width: 1, height: 1 }],
  })),
}));
jest.mock('../../src/ui/customWall', () => ({
  pictureToDataUri: jest.fn(async (src: { uri: string }) =>
    src.uri.startsWith('file:///doc/') ? 'data:image/jpeg;base64,T0xE' : 'data:image/jpeg;base64,UElDSw==',
  ),
  removeOldFile: jest.fn(),
}));
import { Pressable, Text } from 'react-native';
import { createMemoryStore, type Store } from '../../src/store';
import { act } from '@testing-library/react-native';
import { removeOldFile } from '../../src/ui/customWall';
import { addWall, listWalls } from '../../src/ui/wallGallery';
import { AppearanceProvider, useAppearance, useTheme } from '../../src/ui/appearance';
import { buildTheme, parseMode, resolveScheme, resolveWall, wallpapersFor } from '../../src/ui/theme';

describe('mode resolution', () => {
  test('auto follows the system, light and dark override it', () => {
    expect(resolveScheme('auto', 'dark')).toBe('dark');
    expect(resolveScheme('auto', 'light')).toBe('light');
    expect(resolveScheme('auto', null)).toBe('light');
    expect(resolveScheme('light', 'dark')).toBe('light');
    expect(resolveScheme('dark', 'light')).toBe('dark');
  });

  test('an unknown saved mode reads as auto', () => {
    expect(parseMode(null)).toBe('auto');
    expect(parseMode('sepia')).toBe('auto');
    expect(parseMode('dark')).toBe('dark');
  });
});

describe('wallpaper choice', () => {
  test('defaults are Studio (light) and Graphite (dark)', () => {
    expect(resolveWall(null, 'light').id).toBe('studio');
    expect(resolveWall(null, 'dark').id).toBe('graphite');
  });

  test('an unknown or other-scheme id falls back to the default', () => {
    expect(resolveWall('waves', 'light').id).toBe('studio');
    expect(resolveWall('night', 'light').id).toBe('studio');
    expect(resolveWall('dawn', 'dark').id).toBe('graphite');
    expect(resolveWall('night', 'dark').id).toBe('night');
  });

  test('three choices per scheme', () => {
    expect(wallpapersFor('light').map((w) => w.id)).toEqual(['dawn', 'studio', 'plain-light']);
    expect(wallpapersFor('dark').map((w) => w.id)).toEqual(['night', 'graphite', 'plain-dark']);
  });

  test('each wallpaper brings its own title colours', () => {
    expect(buildTheme({ scheme: 'light', wallLight: 'dawn' }).onWall).toBe('#10223d');
    expect(buildTheme({ scheme: 'light', wallLight: 'studio' }).onWall).toBe('#1d1d1f');
    expect(buildTheme({ scheme: 'dark', wallDark: 'night' }).onWall2).toBe('#d5deec');
    expect(buildTheme({ scheme: 'dark', wallDark: 'graphite' }).onWall2).toBe('#c9ced8');
  });

  test('the light choice is used in light, the dark choice in dark', () => {
    const input = { wallLight: 'dawn', wallDark: 'night' };
    expect(buildTheme({ scheme: 'light', ...input }).wall.id).toBe('dawn');
    expect(buildTheme({ scheme: 'dark', ...input }).wall.id).toBe('night');
  });
});

describe('your own photo', () => {
  test('the custom choice is used when its photo exists', () => {
    const w = resolveWall('custom-dark', 'dark', 'file:///me.jpg');
    expect(w.id).toBe('custom-dark');
    expect(w.uri).toBe('file:///me.jpg');
    expect(w.scrim).toBeTruthy();
  });

  test('the custom choice without a photo falls back to the default', () => {
    expect(resolveWall('custom-light', 'light', null).id).toBe('studio');
    expect(resolveWall('custom-dark', 'light', 'file:///me.jpg').id).toBe('studio');
  });

  test('Reduce Transparency hides the photo too', () => {
    const t = buildTheme({
      scheme: 'light',
      wallLight: 'custom-light',
      customLight: 'file:///me.jpg',
      reduceTransparency: true,
    });
    expect(t.wall.image).toBe(false);
    expect(t.wall.uri).toBeUndefined();
  });
});

describe('accessibility fallbacks', () => {
  test('Reduce Transparency drops the image and makes cards solid', () => {
    const t = buildTheme({ scheme: 'dark', wallDark: 'night', reduceTransparency: true });
    expect(t.wall.image).toBe(false);
    expect(t.wall.color).toBe('#18191b');
    expect(t.glass).toBe('#1c1c1e');
    expect(t.onWall).toBe('#f5f5f7');
  });

  test('Increase Contrast uses the stronger values and solid cards', () => {
    const light = buildTheme({ scheme: 'light', highContrast: true });
    expect(light.mute).toBe('#48484a');
    expect(light.line).toBe('#aeaeb2');
    expect(light.glass).toBe('#ffffff');
    const dark = buildTheme({ scheme: 'dark', highContrast: true });
    expect(dark.mute).toBe('#d1d1d6');
    expect(dark.line).toBe('#636366');
  });

  test('without either setting the glass stays see-through', () => {
    const t = buildTheme({ scheme: 'light' });
    expect(t.glass).toBe('rgba(255,255,255,0.62)');
    expect(t.wall.image).toBe(true);
    expect(t.mute).toBe('#6e6e73');
  });

  test('busy wallpapers get more solid cards so small text keeps 4.5:1', () => {
    expect(buildTheme({ scheme: 'light', wallLight: 'dawn' }).glass).toBe('rgba(255,255,255,0.92)');
    expect(buildTheme({ scheme: 'dark', wallDark: 'night' }).glass).toBe('rgba(18,24,38,0.84)');
    expect(buildTheme({ scheme: 'dark', wallDark: 'graphite' }).glass).toBe('rgba(18,24,38,0.5)');
    // Reduce Transparency still wins.
    expect(buildTheme({ scheme: 'light', wallLight: 'dawn', reduceTransparency: true }).glass).toBe('#ffffff');
  });
});

describe('AppearanceProvider', () => {
  function Probe() {
    const t = useTheme();
    const a = useAppearance();
    return (
      <>
        <Text>{`scheme:${t.scheme} wall:${t.wall.id} mode:${a.mode}`}</Text>
        <Pressable onPress={() => a.setMode('dark')}>
          <Text>go dark</Text>
        </Pressable>
        <Pressable onPress={() => a.setWall('dark', 'night')}>
          <Text>pick night</Text>
        </Pressable>
      </>
    );
  }

  test('loads saved choices and saves new ones in the store meta', async () => {
    const store = createMemoryStore();
    await store.setMeta('themeMode', 'light');
    await store.setMeta('wallLight', 'dawn');
    await render(
      <AppearanceProvider store={store}>
        <Probe />
      </AppearanceProvider>,
    );
    await waitFor(() => expect(screen.getByText('scheme:light wall:dawn mode:light')).toBeTruthy());

    await fireEvent.press(screen.getByText('go dark'));
    await fireEvent.press(screen.getByText('pick night'));
    await waitFor(() => expect(screen.getByText('scheme:dark wall:night mode:dark')).toBeTruthy());
    expect(await store.getMeta('themeMode')).toBe('dark');
    expect(await store.getMeta('wallDark')).toBe('night');
    expect(await store.getMeta('wallLight')).toBe('dawn');
  });

  function PhotoProbe() {
    const t = useTheme();
    const a = useAppearance();
    return (
      <>
        <Text>{`scheme:${t.scheme} wall:${t.wall.id} uri:${t.wall.uri ?? 'none'} photos:${a.photos.length}`}</Text>
        <Pressable onPress={() => a.addPhoto('light')}>
          <Text>add</Text>
        </Pressable>
        {a.photos.map((p) => (
          <Pressable key={p.id} onPress={() => a.choosePhoto('light', p.id)}>
            <Text>{`choose ${p.uri}`}</Text>
          </Pressable>
        ))}
        {a.photos.map((p) => (
          <Pressable key={p.id} onPress={() => a.removePhoto(p.id)}>
            <Text>{`remove ${p.uri}`}</Text>
          </Pressable>
        ))}
      </>
    );
  }
  const show = (store: Store) =>
    render(
      <AppearanceProvider store={store}>
        <PhotoProbe />
      </AppearanceProvider>,
    );
  const PICK = 'data:image/jpeg;base64,UElDSw==';
  const OTHER = 'data:image/jpeg;base64,T1RIRVI=';

  test("adding a photo puts it in the shared gallery and makes it this device's background", async () => {
    const store = createMemoryStore();
    await store.setMeta('themeMode', 'light');
    await show(store);
    await fireEvent.press(screen.getByText('add'));
    await waitFor(() => expect(screen.getByText(`scheme:light wall:custom-light uri:${PICK} photos:1`)).toBeTruthy());
    const [photo] = listWalls(await store.getAll());
    expect(photo.uri).toBe(PICK);
    expect(await store.getMeta('wallLight')).toBe('custom-light');
    expect(await store.getMeta('wallLightPhoto')).toBe(photo.id);
  });

  test('a photo added on another device appears and can be chosen', async () => {
    const store = createMemoryStore();
    await store.setMeta('themeMode', 'light');
    await show(store);
    await act(async () => {
      await addWall(store, OTHER); // as a sync pull would
    });
    await waitFor(() => expect(screen.getByText(`scheme:light wall:studio uri:none photos:1`)).toBeTruthy());
    await fireEvent.press(screen.getByText(`choose ${OTHER}`));
    await waitFor(() => expect(screen.getByText(`scheme:light wall:custom-light uri:${OTHER} photos:1`)).toBeTruthy());
  });

  test('removing a photo removes it from the gallery; a device using it goes back to the default', async () => {
    const store = createMemoryStore();
    await store.setMeta('themeMode', 'light');
    const id = await addWall(store, OTHER);
    await store.setMeta('wallLight', 'custom-light');
    await store.setMeta('wallLightPhoto', id);
    await show(store);
    await waitFor(() => expect(screen.getByText(`scheme:light wall:custom-light uri:${OTHER} photos:1`)).toBeTruthy());
    await fireEvent.press(screen.getByText(`remove ${OTHER}`));
    await waitFor(() => expect(screen.getByText('scheme:light wall:studio uri:none photos:0')).toBeTruthy());
    expect(listWalls(await store.getAll())).toEqual([]);
    expect(await store.getMeta('wallLightPhoto')).toBeNull();
    expect(await store.getMeta('wallLight')).toBe('studio');
  });

  test('removed on another device: this one falls back to the default', async () => {
    const store = createMemoryStore();
    await store.setMeta('themeMode', 'light');
    const id = await addWall(store, OTHER);
    await store.setMeta('wallLight', 'custom-light');
    await store.setMeta('wallLightPhoto', id);
    await show(store);
    await waitFor(() => expect(screen.getByText(`scheme:light wall:custom-light uri:${OTHER} photos:1`)).toBeTruthy());
    const [photo] = listWalls(await store.getAll());
    await act(async () => {
      await store.remove(photo.localId); // as a sync pull of the deletion would
    });
    await waitFor(() => expect(screen.getByText('scheme:light wall:studio uri:none photos:0')).toBeTruthy());
  });

  test('a photo saved on this device before syncing existed moves into the shared gallery', async () => {
    const store = createMemoryStore();
    await store.setMeta('themeMode', 'light');
    await store.setMeta('wallLight', 'custom-light');
    await store.setMeta('wallLightPhoto', OTHER); // the web kept the picture itself
    await store.setMeta('wallDarkPhoto', 'file:///doc/walls/custom-dark-1.jpg'); // the iPhone kept a file
    await show(store);
    await waitFor(() => expect(screen.getByText(`scheme:light wall:custom-light uri:${OTHER} photos:2`)).toBeTruthy());
    const walls = listWalls(await store.getAll());
    expect(walls.map((w) => w.uri).sort()).toEqual([OTHER, 'data:image/jpeg;base64,T0xE'].sort());
    expect(await store.getMeta('wallLightPhoto')).toBe(walls.find((w) => w.uri === OTHER)!.id);
    expect(removeOldFile).toHaveBeenCalledWith('file:///doc/walls/custom-dark-1.jpg');
  });

  test('outside a provider useTheme gives the defaults', async () => {
    await render(<Probe />);
    expect(screen.getByText(/wall:(studio|graphite) mode:auto/)).toBeTruthy();
  });
});
