// /habits: the week, month and year of habits; a day opens its Today screen.
import { Stack, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HabitsScreen } from '@/src/habits/HabitsScreen';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function HabitsRoute() {
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      {/* The page draws its own large title (owner's mockup); the bar keeps only Back. */}
      <Stack.Screen options={{ title: 'Habits', headerTitle: '' }} />
      <HabitsScreen onOpenDay={(key) => router.push(`/day/${key}`)} onGo={(href) => router.push(href)} />
    </SafeAreaView>
  );
}
