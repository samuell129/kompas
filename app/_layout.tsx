import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import 'react-native-reanimated';

import { AppearanceProvider, useTheme } from '@/src/ui/appearance';
import { WallpaperScene } from '@/src/ui/Wallpaper';
import { NotesProvider, useNotesStore } from '@/src/notes/NotesContext';
import { initAuth } from '@/src/auth';
import { useSyncScheduler } from '@/src/sync/syncStatus';

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from 'expo-router';

export const unstable_settings = {
  // Ensure that reloading on `/note/<id>` keeps a back button present.
  anchor: '(tabs)',
};

// Web: finish a pending sign-in redirect before the router rewrites the URL hash.
initAuth();

// Web only, never in the dev server: register the offline service worker once the page has loaded.
if (Platform.OS === 'web' && !__DEV__ && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/kompas/sw.js', { scope: '/kompas/' }).catch(() => undefined);
  });
}

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  // Expo Router uses Error Boundaries to catch errors in the navigation tree.
  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return <RootLayoutNav />;
}

// Mounted inside NotesProvider: needs the same store object the notes service uses.
function SyncScheduler() {
  useSyncScheduler();
  return null;
}

function RootLayoutNav() {
  return (
    <NotesProvider>
      <SyncScheduler />
      <WithAppearance />
    </NotesProvider>
  );
}

// Appearance is saved in the notes store's meta, so it mounts inside NotesProvider.
function WithAppearance() {
  const store = useNotesStore();
  return (
    <AppearanceProvider store={store}>
      <ThemedStack />
    </AppearanceProvider>
  );
}

function ThemedStack() {
  const t = useTheme();
  const base = t.dark ? DarkTheme : DefaultTheme;
  // Each screen draws the wallpaper itself (WallpaperScene); the navigator's own background stays clear.
  const nav = {
    ...base,
    colors: { ...base.colors, background: 'transparent', primary: t.fill },
  };
  return (
    <View style={{ flex: 1, backgroundColor: t.wall.color }}>
      <ThemeProvider value={nav}>
        {/* iOS 26 draws a see-through header by default and lays the screen under it;
          a solid header keeps the editor toolbar below the status bar and header. */}
        <Stack
          // The tabs draw their own (one per tab); pushed screens get theirs here.
          screenLayout={({ route, children }) =>
            route.name === '(tabs)' ? children : <WallpaperScene>{children}</WallpaperScene>
          }
          screenOptions={{
            headerTransparent: false,
            contentStyle: { backgroundColor: 'transparent' },
          }}>
          {/* title is the back-button label on pushed screens (otherwise "(tabs)"). */}
          <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Kompas' }} />
          <Stack.Screen name="note/[localId]" options={{ title: 'Note' }} />
          <Stack.Screen name="conflicts" options={{ title: 'Conflicts' }} />
        </Stack>
      </ThemeProvider>
    </View>
  );
}
