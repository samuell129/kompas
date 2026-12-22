// The back pill over a page's big title: the frame hands the pill down, the page's title row puts it on
// its own first row with the title on the second (owner, 20 Dec 2026; it sat left of the title before,
// docs/mockups/back-bend.png) and claims it, so the frame draws no row of its own.
import { createContext, useContext, useLayoutEffect, type ReactNode } from 'react';
import { View } from 'react-native';

export const PillSlot = createContext<{ pill: ReactNode; claim: () => void | (() => void) } | null>(null);

export function TitleRow({ children }: { children: ReactNode }) {
  const slot = useContext(PillSlot);
  const claim = slot?.claim;
  useLayoutEffect(() => claim?.(), [claim]);
  if (!slot) return <>{children}</>;
  return (
    <View testID="title-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 10, flexShrink: 1 }}>
      <View>{slot.pill}</View>
      <View style={{ flexShrink: 1, maxWidth: '100%' }}>{children}</View>
    </View>
  );
}
