// /food: Food (spec 8.17): recipes by category, ready in 30 minutes, tips, difficulty.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FoodScreen } from '@/src/collections/FoodScreen';
import { useBeside } from '@/src/ui/useBeside';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function Route() {
  const { open } = useLocalSearchParams<{ open?: string }>();
  const { onOpen, onClose } = useBeside('/item/');
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      {/* The page draws its own large title; the bar keeps only Back. */}
      <Stack.Screen options={{ title: 'Food', headerTitle: '' }} />
      <FoodScreen open={open || undefined} onOpen={onOpen} onClose={onClose} />
    </SafeAreaView>
  );
}
