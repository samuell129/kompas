// The running workout, floating over every other screen (spec 8.12): its name and clock; tap opens
// the timer. Sits just above the focus pill's place so both can show at once.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useWindowSize } from '../ui/useWindowSize';
import { PILL_BOTTOM } from '../focus/FocusPill';
import { SIDEBAR_MIN_WIDTH } from '../ui/GlassTabBar';
import { usePhoneLift } from '../ui/phoneRoom';
import { useTheme } from '../ui/useTheme';
import { sessionClock } from './SessionScreen';
import { useSession } from './SessionProvider';
import { shrink } from '../ui/press';

export function SessionPill({ onOpen, hidden }: { onOpen: () => void; hidden?: boolean }) {
  const t = useTheme();
  const api = useSession();
  const { width } = useWindowSize();
  const lift = usePhoneLift();
  const s = api?.session;
  if (!s || hidden) return null;
  const wide = width >= SIDEBAR_MIN_WIDTH;
  const { text } = sessionClock(s, api!.now);
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: (wide ? 20 : PILL_BOTTOM + lift) + 56 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open workout ${s.name}`}
        onPress={onOpen}
        style={({ pressed }) => [styles.pill, { backgroundColor: t.paper, gap: t.space.sm }, shrink(pressed)]}
      >
        <Text numberOfLines={1} style={[t.type.small, styles.name, { color: t.ink }]}>
          {s.name}
        </Text>
        <Text testID="session-pill-clock" style={[t.type.body, styles.clock, { color: s.paused !== null ? t.mute : t.ink }]}>
          {text}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: 12 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    minHeight: 44,
    borderRadius: 999,
    maxWidth: 360,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  name: { fontWeight: '600', flexShrink: 1 },
  clock: { fontVariant: ['tabular-nums'], fontWeight: '600' },
});
