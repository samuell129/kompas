// The page of one note: the shared page width, and on the PC the paper is a card with round corners and
// room around it, like every other card (owner, 23 Dec 2026). On the phone it fills the screen.
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../ui/appearance';
import { PAGE_MAX } from '../ui/pageWidth';
import { SIDEBAR_MIN_WIDTH } from '../ui/GlassTabBar';
import { useWindowSize } from '../ui/useWindowSize';

export function NotePage({ above, children }: { /** Shown over the paper. */ above?: ReactNode; children: ReactNode }) {
  const t = useTheme();
  const wide = useWindowSize().width >= SIDEBAR_MIN_WIDTH;
  return (
    <View testID="note-page" style={[styles.page, wide && styles.room]}>
      {above}
      <View testID="note-paper" style={[styles.paper, wide && { borderRadius: t.radii.card, overflow: 'hidden' }]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  room: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16 },
  paper: { flex: 1 },
});
