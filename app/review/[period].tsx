// /review/<period>: a week (2026-W50), month (2026-12), quarter (2026-Q4) or year (2026) review.
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ReviewScreen } from '@/src/reviews/ReviewScreen';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function ReviewRoute() {
  const { period } = useLocalSearchParams<{ period: string }>();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      {/* The page draws its own large title; the bar keeps only Back. */}
      <Stack.Screen options={{ title: 'Review', headerTitle: '' }} />
      <ReviewScreen
        periodKey={String(period ?? '')}
        onOpen={(href) => router.push(href)}
        onBack={() => (router.canGoBack() ? router.back() : router.navigate('/' as Href))}
      />
    </SafeAreaView>
  );
}
