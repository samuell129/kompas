// PC (web): JS tabs with Kompas's own glass bar: a floating sidebar on wide windows, a bottom bar on
// narrow ones (only the five phone tabs; see PHONE_TABS). Each tab page draws its own title (TabScreen), so the tabs show no header.
// Ctrl/⌘+\ hides the sidebar (Apple: let people hide it); a small button then brings it back.
import { Tabs } from 'expo-router';
import { useState } from 'react';
import { useWindowSize } from '@/src/ui/useWindowSize';
import { GlassTabBar, SIDEBAR_MIN_WIDTH, ShowSidebar } from '@/src/ui/GlassTabBar';
import { newMade, PhoneTopSlot, type PhoneSlot } from '@/src/ui/phoneTop';
import { SIDEBAR_TABS } from '@/src/ui/sidebarRules';
import { useSidebarHidden } from '@/src/ui/useGlobalShortcuts';

/** Tab pages with a back button of their own on the phone (TabScreen's `back`). */
const PILLED = new Set(['inbox', 'notes', 'settings', 'areas']);

export default function TabLayout() {
  const { width } = useWindowSize();
  const wide = width >= SIDEBAR_MIN_WIDTH;
  const hidden = useSidebarHidden();
  // Tab pages stay mounted behind each other: each has its own list of what it makes for the "+".
  const [slots] = useState(
    () => new Map(SIDEBAR_TABS.map(({ name }): [string, PhoneSlot] => [name, { made: newMade(), pill: PILLED.has(name) }])),
  );
  return (
    <Tabs
      tabBar={(props) => (wide && hidden ? <ShowSidebar /> : <GlassTabBar {...props} wide={wide} madeOn={(tab) => slots.get(tab)!.made} />)}
      screenLayout={({ children, route }) => (
        <PhoneTopSlot.Provider value={wide ? null : (slots.get(route.name) ?? null)}>{children}</PhoneTopSlot.Provider>
      )}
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
