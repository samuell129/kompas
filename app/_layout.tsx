import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, usePathname, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';

import { AppearanceProvider, useTheme } from '@/src/ui/appearance';
import { useBrowserChrome } from '@/src/ui/browserChrome';
import { Wallpaper } from '@/src/ui/Wallpaper';
import { PcFrame } from '@/src/ui/PcFrame';
import { DesktopBar, DesktopBarTools, hasDesktopBar, useFocusPillOpen } from '@/src/ui/DesktopBar';
import { SCREEN_TITLES } from '@/src/ui/sidebarRules';
import { NotesProvider, useNotesStore } from '@/src/notes/NotesContext';
import { initAuth } from '@/src/auth';
import { useSyncScheduler, useSyncStatus } from '@/src/sync/syncStatus';
import { settleFolders } from '@/src/files/owedFolders';
import { useFilesClient } from '@/src/files/useFilesClient';
import { keepStorage } from '@/src/store/keepStorage';
import { NewTaskProvider } from '@/src/tasks/NewTask';
import { FocusProvider } from '@/src/focus/FocusProvider';
import { SessionProvider } from '@/src/fitness/SessionProvider';
import { SessionPill } from '@/src/fitness/SessionPill';
import { EventsProvider } from '@/src/calendar/EventsProvider';
import { FocusPill } from '@/src/focus/FocusPill';
import { usePcReminders } from '@/src/reminders/usePcReminders';
import { useReminderKeeper } from '@/src/reminders/useReminderKeeper';
import { useOpenFromReminder } from '@/src/reminders/useOpenFromReminder';
import { useGlobalShortcuts } from '@/src/ui/useGlobalShortcuts';
import { ShortcutsSheet } from '@/src/ui/ShortcutsSheet';
import { SearchSheet } from '@/src/search/SearchSheet';
import { NoticeHost } from '@/src/ui/NoticeHost';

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
// This module can run after 'load' has already fired (the bundle loads late), so check readyState too.
if (Platform.OS === 'web' && !__DEV__ && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const register = () => {
    navigator.serviceWorker.register('/kompas/sw.js', { scope: '/kompas/' }).catch(() => undefined);
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

if (Platform.OS === 'web') void keepStorage();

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
  const store = useNotesStore();
  const files = useFilesClient();
  const { lastSync } = useSyncStatus();
  useEffect(() => {
    if (lastSync) void settleFolders(store, files).catch((e) => console.warn('Deleting files of deleted items failed', e));
  }, [lastSync, store, files]);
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

function GlobalShortcuts() {
  useGlobalShortcuts();
  useOpenFromReminder();
  useReminderKeeper();
  usePcReminders();
  return null;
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
  const pathname = usePathname();
  useBrowserChrome(t.wall.color, t.dark);
  const bar = hasDesktopBar();
  const focusOpen = useFocusPillOpen();
  const base = t.dark ? DarkTheme : DefaultTheme;
  // Each screen draws the wallpaper itself (WallpaperScene); the navigator's own background stays clear.
  const nav = {
    ...base,
    colors: { ...base.colors, background: 'transparent', primary: t.fill },
  };
  return (
    <View style={{ flex: 1, backgroundColor: t.wall.color }}>
      {/* PC: the strip behind the sidebar shows the same (window-pinned) wallpaper. */}
      {Platform.OS === 'web' && <Wallpaper />}
      <View style={{ flex: 1 }}>
        <ThemeProvider value={nav}>
          <FocusProvider>
            <SessionProvider>
              <EventsProvider>
                <NewTaskProvider>
                  <GlobalShortcuts />
                  <ShortcutsSheet />
                  <SearchSheet onOpen={(href) => router.push(href)} />
                  {/* The Kompas PC app: its top bar, which moves the window; Windows' buttons sit on its right. */}
                  <DesktopBar ink={t.ink}>
                    <DesktopBarTools />
                  </DesktopBar>
                  {/* iPhone: a see-through header (Liquid Glass on iOS 26) over the wallpaper; screens start below it
            (useHeaderHeight / contentInsetAdjustmentBehavior). PC: a near-opaque header. */}
                  <Stack
                    // The tabs draw their own (one per tab); pushed screens get theirs here, with the sidebar on the PC.
                    screenLayout={({ route, navigation, children }) =>
                      route.name === '(tabs)' ? (
                        children
                      ) : (
                        <PcFrame screen={route.name} routeKey={route.key} navigation={navigation}>
                          {children}
                        </PcFrame>
                      )
                    }
                    screenOptions={{
                      // Web: no header strip; PcFrame draws a floating back pill (and the sidebar on the PC).
                      headerShown: Platform.OS !== 'web',
                      headerTransparent: Platform.OS === 'ios',
                      headerStyle: Platform.OS === 'ios' ? undefined : { backgroundColor: t.paper },
                      headerTintColor: t.link,
                      headerTitleStyle: { color: t.ink },
                      headerShadowVisible: false,
                      contentStyle: { backgroundColor: 'transparent' },
                    }}
                  >
                    {/* title is the back-button label on pushed screens (otherwise "(tabs)"). */}
                    <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Kompas' }} />
                    {Object.entries(SCREEN_TITLES).map(([name, title]) => (
                      <Stack.Screen key={name} name={name} options={{ title }} />
                    ))}
                  </Stack>
                  {/* The running focus timer floats over every screen. */}
                  {/* In the PC app's bar it is a chip; the chip opens the pill under the bar. */}
                  {(!bar || focusOpen) && <FocusPill docked={bar} onOpen={(id) => router.push(`/task/${id}` as Href)} />}
                  {/* The running workout too, except on its own timer screen. */}
                  <SessionPill hidden={bar || pathname === '/workout'} onOpen={() => router.push('/workout' as Href)} />
                  {/* "Not saved, Try again" and "Deleted, Undo", over every page. */}
                  <NoticeHost />
                </NewTaskProvider>
              </EventsProvider>
            </SessionProvider>
          </FocusProvider>
        </ThemeProvider>
      </View>
    </View>
  );
}
