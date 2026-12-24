// /money-page/<page>: one Money page (cashflow, accounts, transactions, budget…).
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MoneyScreen } from '@/src/money/MoneyScreen';
import { MoneyPageScreen } from '@/src/money/MoneyPageScreen';
import { MONEY_PAGES, isMoneyPage } from '@/src/money/moneyUi';
import { useBeside } from '@/src/ui/useBeside';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function Route() {
  const { page } = useLocalSearchParams<{ page: string }>();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  const beside = useBeside('/money-page/', 'page', '/money');
  const p = isMoneyPage(page) ? page : 'transactions';
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: MONEY_PAGES.find((x) => x.value === p)?.label ?? 'Money', headerTitle: '' }} />
      {beside.split ? (
        <MoneyScreen page={p} onOpen={beside.onOpen} />
      ) : (
        // The pills move between the Money pages without piling them up behind Back; anything else opens over them.
        <MoneyPageScreen page={p} onOpen={(href: Href) => (String(href).startsWith('/money') ? router.replace(href) : router.push(href))} />
      )}
    </SafeAreaView>
  );
}
