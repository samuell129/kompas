// PC (web): JS tabs with Kompas's own glass bar: a floating sidebar on wide windows, a bottom bar on
// narrow ones (only the five phone tabs; see PHONE_TABS). Each tab page draws its own title (TabScreen), so the tabs show no header.
// Ctrl/⌘+\ hides the sidebar (Apple: let people hide it); a small button then brings it back.
import { Tabs } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { useTheme } from '@/src/ui/appearance';
import { GlassTabBar, SIDEBAR_MIN_WIDTH } from '@/src/ui/GlassTabBar';
import { toggleSidebar, useSidebarHidden } from '@/src/ui/useGlobalShortcuts';

function ShowSidebar() {
  const t = useTheme();
  return (
    <View style={{ width: 56, paddingTop: 16, alignItems: 'center' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Show sidebar"
        onPress={toggleSidebar}
        style={({ hovered }: { hovered?: boolean }) => ({
          width: 40,
          height: 40,
          borderRadius: 20,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: hovered ? t.fill + '33' : t.solid ? t.solidCard : t.glass2,
        })}
      >
        <SymbolView name={{ ios: 'sidebar.left', android: 'menu', web: 'menu' } as never} tintColor={t.onWall} size={20} />
      </Pressable>
    </View>
  );
}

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
