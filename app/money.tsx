// /money: Money (spec 8.17, Stage 8): left to spend, wealth, cashflow, investments, budget, bills.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MoneyScreen } from '@/src/money/MoneyScreen';
import { isMoneyPage } from '@/src/money/moneyUi';
import { useBeside } from '@/src/ui/useBeside';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function Route() {
  const { open } = useLocalSearchParams<{ open?: string }>();
  const { onOpen } = useBeside('/money-page/');
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      {/* The page draws its own large title; the bar keeps only Back. */}
      <Stack.Screen options={{ title: 'Money', headerTitle: '' }} />
      <MoneyScreen page={isMoneyPage(open) ? open : undefined} onOpen={onOpen} />
    </SafeAreaView>
  );
}
