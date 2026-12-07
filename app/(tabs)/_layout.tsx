import { SymbolView } from 'expo-symbols';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';

import { useTheme } from '@/src/ui/useTheme';

const icon = (ios: string, android: string) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <SymbolView name={{ ios, android, web: android } as any} tintColor={color} size={26} />;
  };

export default function TabLayout() {
  const t = useTheme();

  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: t.fill, sceneStyle: { backgroundColor: 'transparent' } }}>
      <Tabs.Screen name="index" options={{ title: 'Inbox', tabBarIcon: icon('tray', 'inbox') }} />
      <Tabs.Screen name="notes" options={{ title: 'Notes', tabBarIcon: icon('doc.text', 'description') }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: icon('gearshape', 'settings') }} />
    </Tabs>
  );
}
