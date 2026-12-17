// /food: Food (spec 8.17): recipes by category, ready in 30 minutes, tips, difficulty.
import { Stack, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FoodScreen } from '@/src/collections/FoodScreen';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function Route() {
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      {/* The page draws its own large title; the bar keeps only Back. */}
      <Stack.Screen options={{ title: 'Food', headerTitle: '' }} />
      <FoodScreen onOpen={(href: Href) => router.push(href)} />
    </SafeAreaView>
  );
}
