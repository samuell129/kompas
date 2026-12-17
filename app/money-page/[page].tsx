// /money-page/<page>: one Money page (transactions, budget, planned, stocks, crypto, children, rules).
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MoneyPageScreen } from '@/src/money/MoneyPageScreen';
import { MONEY_PAGES, isMoneyPage } from '@/src/money/moneyUi';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function Route() {
  const { page } = useLocalSearchParams<{ page: string }>();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  const p = isMoneyPage(page) ? page : 'transactions';
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: MONEY_PAGES.find((x) => x.value === p)?.label ?? 'Money', headerTitle: '' }} />
      {/* The pills move between the Money pages without piling them up behind Back. */}
      <MoneyPageScreen page={p} onOpen={(href: Href) => router.replace(href)} />
    </SafeAreaView>
  );
}
