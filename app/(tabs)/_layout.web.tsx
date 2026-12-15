// PC (web): JS tabs with Kompas's own glass bar: a floating sidebar on wide windows, a bottom bar on
// narrow ones (only the five phone tabs; see PHONE_TABS). Each tab page draws its own title (TabScreen), so the tabs show no header.
// Ctrl/⌘+\ hides the sidebar (Apple: let people hide it); a small button then brings it back.
import { Tabs } from 'expo-router';
import { useWindowDimensions } from 'react-native';
import { GlassTabBar, SIDEBAR_MIN_WIDTH, ShowSidebar } from '@/src/ui/GlassTabBar';
import { SIDEBAR_TABS } from '@/src/ui/sidebarRules';
import { useSidebarHidden } from '@/src/ui/useGlobalShortcuts';

export default function TabLayout() {
  const { width } = useWindowDimensions();
  const wide = width >= SIDEBAR_MIN_WIDTH;
  const hidden = useSidebarHidden();
  return (
    <Tabs
      tabBar={(props) => (wide && hidden ? <ShowSidebar /> : <GlassTabBar {...props} wide={wide} />)}
      screenOptions={{
        headerShown: false,
        tabBarPosition: wide ? 'left' : 'bottom',
        sceneStyle: { backgroundColor: 'transparent' },
      }}
    >
      {SIDEBAR_TABS.map(({ name, title }) => (
        <Tabs.Screen key={name} name={name} options={{ title }} />
      ))}
    </Tabs>
  );
}
