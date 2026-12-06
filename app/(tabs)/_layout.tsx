import { SymbolView } from 'expo-symbols';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';

const icon = (ios: string, android: string) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <SymbolView name={{ ios, android, web: android } as any} tintColor={color} size={26} />;
  };

export default function TabLayout() {
  const colorScheme = useColorScheme();

  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: Colors[colorScheme].tint }}>
      <Tabs.Screen name="index" options={{ title: 'Inbox', tabBarIcon: icon('tray', 'inbox') }} />
      <Tabs.Screen name="notes" options={{ title: 'Notes', tabBarIcon: icon('doc.text', 'description') }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: icon('gearshape', 'settings') }} />
    </Tabs>
  );
}
