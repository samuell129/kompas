// The floating back button: a round glass button with only the chevron, as in iOS 26 (owner's pick B,
// 20 Dec, docs/mockups/back-apple.png; before it was a "‹ Tasks" pill, docs/mockups/back-phone.png).
// Where it goes is in its screen-reader label, "Back to Tasks".
import { StyleSheet } from 'react-native';
import { Pressable } from './Pressable';
import { SymbolView } from 'expo-symbols';
import { useTheme } from './appearance';
import { GlassCard } from './glass';

export function BackPill({ label, onPress }: { label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Back to ${label}`}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.wrap, pressed && { transform: [{ scale: t.motion.pressScale }] }]}
    >
      <GlassCard testID="back-circle" floating style={[styles.circle, { borderColor: t.edge }]}>
        <SymbolView
          name={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' } as never}
          size={22}
          weight="semibold"
          tintColor={t.ink}
        />
      </GlassCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'flex-start', borderRadius: 22 },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    padding: 0,
    paddingVertical: 0,
    paddingHorizontal: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
