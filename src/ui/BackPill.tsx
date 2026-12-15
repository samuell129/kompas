// The floating back button (owner's draft docs/mockups/back-phone.png): a glass pill, "‹ Tasks", over the
// wallpaper instead of a header strip.
import { Pressable, StyleSheet, Text } from 'react-native';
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
      <GlassCard floating style={[styles.pill, { borderRadius: t.radii.pill }]}>
        <Text style={[styles.chevron, { color: t.link }]}>‹</Text>
        <Text numberOfLines={1} style={[styles.label, { color: t.link }]}>
          {label}
        </Text>
      </GlassCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'flex-start',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    borderRadius: 999,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 40,
    paddingVertical: 0,
    paddingHorizontal: 14,
    maxWidth: 240,
  },
  chevron: { fontSize: 24, lineHeight: 26, fontWeight: '400', marginTop: -2 },
  label: { fontSize: 16, fontWeight: '600' },
});
