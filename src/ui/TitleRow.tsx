// The back pill beside a page's big title (owner's draft docs/mockups/back-bend.png, A): the frame hands
// the pill down, the page's title row places it left of the title and claims it, so the frame drops the
// pill's own row and the page starts one row higher.
import { createContext, useContext, useLayoutEffect, type ReactNode } from 'react';
import { View } from 'react-native';

export const PillSlot = createContext<{ pill: ReactNode; claim: () => void } | null>(null);

export function TitleRow({ children }: { children: ReactNode }) {
  const slot = useContext(PillSlot);
  const claim = slot?.claim;
  useLayoutEffect(() => {
    claim?.();
  }, [claim]);
  if (!slot) return <>{children}</>;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1 }}>
      <View>{slot.pill}</View>
      <View style={{ flexShrink: 1 }}>{children}</View>
    </View>
  );
}
