// PC (web): JS tabs with Kompas's own glass bar: a floating sidebar on wide windows, a bottom bar on
// narrow ones (only the five phone tabs; see PHONE_TABS). Each tab page draws its own title (TabScreen), so the tabs show no header.
import { Tabs } from 'expo-router';
import { useWindowDimensions } from 'react-native';
import { GlassTabBar, SIDEBAR_MIN_WIDTH } from '@/src/ui/GlassTabBar';

export default function TabLayout() {
  const { width } = useWindowDimensions();
  const wide = width >= SIDEBAR_MIN_WIDTH;
  return (
    <Tabs
      tabBar={(props) => <GlassTabBar {...props} wide={wide} />}
      screenOptions={{
        headerShown: false,
        tabBarPosition: wide ? 'left' : 'bottom',
        sceneStyle: { backgroundColor: 'transparent' },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="inbox" options={{ title: 'Inbox' }} />
      <Tabs.Screen name="calendar" options={{ title: 'Calendar' }} />
      <Tabs.Screen name="ongoing" options={{ title: 'Ongoing' }} />
      <Tabs.Screen name="areas" options={{ title: 'Areas' }} />
      <Tabs.Screen name="collections" options={{ title: 'Collections' }} />
      <Tabs.Screen name="notes" options={{ title: 'Notes' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}
