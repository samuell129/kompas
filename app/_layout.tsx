import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, usePathname, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import 'react-native-reanimated';

import { AppearanceProvider, useTheme } from '@/src/ui/appearance';
import { useBrowserChrome } from '@/src/ui/browserChrome';
import { Wallpaper } from '@/src/ui/Wallpaper';
import { PcFrame } from '@/src/ui/PcFrame';
import { SIDEBAR_MIN_WIDTH } from '@/src/ui/GlassTabBar';
import { hasOwnTitle } from '@/src/ui/sidebarRules';
import { NotesProvider, useNotesStore } from '@/src/notes/NotesContext';
import { initAuth } from '@/src/auth';
import { useSyncScheduler } from '@/src/sync/syncStatus';
import { NewTaskProvider } from '@/src/tasks/NewTask';
import { FocusProvider } from '@/src/focus/FocusProvider';
import { SessionProvider } from '@/src/fitness/SessionProvider';
import { SessionPill } from '@/src/fitness/SessionPill';
import { EventsProvider } from '@/src/calendar/EventsProvider';
import { FocusPill } from '@/src/focus/FocusPill';
import { useGlobalShortcuts } from '@/src/ui/useGlobalShortcuts';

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

function GlobalShortcuts() {
  useGlobalShortcuts();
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
  const { width } = useWindowDimensions();
  const pcWide = Platform.OS === 'web' && width >= SIDEBAR_MIN_WIDTH;
  useBrowserChrome(t.wall.color, t.dark);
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
      <ThemeProvider value={nav}>
        <FocusProvider>
          <SessionProvider>
            <EventsProvider>
              <NewTaskProvider>
                <GlobalShortcuts />
                {/* iPhone: a see-through header (Liquid Glass on iOS 26) over the wallpaper; screens start below it
            (useHeaderHeight / contentInsetAdjustmentBehavior). PC: a near-opaque header. */}
                <Stack
                  // The tabs draw their own (one per tab); pushed screens get theirs here, with the sidebar on the PC.
                  screenLayout={({ route, children }) =>
                    route.name === '(tabs)' ? children : <PcFrame screen={route.name}>{children}</PcFrame>
                  }
                  screenOptions={({ route }) => ({
                    // PC: pages with their own big title need no header strip; the sidebar is the way around.
                    headerShown: !(pcWide && hasOwnTitle(route.name)),
                    headerTransparent: Platform.OS === 'ios',
                    headerStyle: Platform.OS === 'ios' ? undefined : { backgroundColor: t.paper },
                    headerTintColor: t.link,
                    headerTitleStyle: { color: t.ink },
                    headerShadowVisible: false,
                    contentStyle: { backgroundColor: 'transparent' },
                  })}
                >
                  {/* title is the back-button label on pushed screens (otherwise "(tabs)"). */}
                  <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Kompas' }} />
                  <Stack.Screen name="note/[localId]" options={{ title: 'Note' }} />
                  <Stack.Screen name="conflicts" options={{ title: 'Conflicts' }} />
                  <Stack.Screen name="day/[date]" options={{ title: 'Day' }} />
                  <Stack.Screen name="habits" options={{ title: 'Habits' }} />
                  <Stack.Screen name="later" options={{ title: 'Later' }} />
                  <Stack.Screen name="tasks" options={{ title: 'Tasks' }} />
                  <Stack.Screen name="task/[id]" options={{ title: 'Task' }} />
                  <Stack.Screen name="projects" options={{ title: 'Projects' }} />
                  <Stack.Screen name="project/[id]" options={{ title: 'Project' }} />
                  <Stack.Screen name="goals" options={{ title: 'Goals' }} />
                  <Stack.Screen name="goal/[id]" options={{ title: 'Goal' }} />
                  <Stack.Screen name="review/[period]" options={{ title: 'Review' }} />
                  <Stack.Screen name="journal" options={{ title: 'Journal' }} />
                  <Stack.Screen name="personal" options={{ title: 'Personal' }} />
                  <Stack.Screen name="work" options={{ title: 'Work' }} />
                  <Stack.Screen name="event/new" options={{ title: 'New event' }} />
                  <Stack.Screen name="event/[cal]/[id]" options={{ title: 'Event' }} />
                  <Stack.Screen name="workout" options={{ title: 'Workout' }} />
                  <Stack.Screen name="routines" options={{ title: 'Routines' }} />
                  <Stack.Screen name="routine/[id]" options={{ title: 'Routine' }} />
                  <Stack.Screen name="health" options={{ title: 'Health & Fitness' }} />
                </Stack>
                {/* The running focus timer floats over every screen. */}
                <FocusPill onOpen={(id) => router.push(`/task/${id}` as Href)} />
                {/* The running workout too, except on its own timer screen. */}
                <SessionPill hidden={pathname === '/workout'} onOpen={() => router.push('/workout' as Href)} />
              </NewTaskProvider>
            </EventsProvider>
          </SessionProvider>
        </FocusProvider>
      </ThemeProvider>
    </View>
  );
}
