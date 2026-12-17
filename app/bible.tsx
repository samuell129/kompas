// /bible: Bible verses (spec 8.14): study passages, daily verses, saved verses.
import { Stack, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BibleScreen } from '@/src/god/BibleScreen';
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
      <Stack.Screen options={{ title: 'Bible verses', headerTitle: '' }} />
      <BibleScreen onOpen={(href: Href) => router.push(href)} />
    </SafeAreaView>
  );
}
