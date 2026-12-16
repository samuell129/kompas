// /god: the God collection (owner, 2026-12-14): Bible verses, Sbor, Worship, Zamyšlení and the
// verse of the day, which used to be a card on Home.
import { Stack, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform, ScrollView, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GodCard, GodHeader } from '@/src/home/HomeCards';
import { dayKey } from '@/src/days/dates';
import { SIDEBAR_MIN_WIDTH } from '@/src/ui/GlassTabBar';
import { useNow } from '@/src/ui/useNow';
import { useWebAppInsets } from '@/src/ui/webAppInsets';
import { PAGE_MAX } from '@/src/ui/pageWidth';

export default function GodRoute() {
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  const { width } = useWindowDimensions();
  const todayKey = dayKey(useNow(60_000));
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: 'God' }} />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 16, width: '100%', maxWidth: PAGE_MAX, alignSelf: 'center' }}
      >
        <GodHeader />
        <GodCard todayKey={todayKey} wide={width >= SIDEBAR_MIN_WIDTH} onOpen={(href: Href) => router.push(href)} />
      </ScrollView>
    </SafeAreaView>
  );
}
