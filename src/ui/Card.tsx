// The glass card of the Home mockup: a title row (with an optional right-hand part) over its content.
// With foldKey, a round chevron folds it on narrow windows (any width with foldAnyWidth); the choice is remembered on this device.
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { Pressable } from './Pressable';
import { SymbolView } from 'expo-symbols';
import { GlassCard } from './glass';
import { useTheme } from './appearance';
import { usePersistentFlag } from './usePersistentFlag';
import { shrink } from './press';
import { SECTION_HEADING } from './heading';

interface Props {
  title: string;
  right?: ReactNode;
  foldKey?: string;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** Folds on every width, not only narrow windows (the Folders block, 20 Dec). */
  foldAnyWidth?: boolean;
  /** Shown instead of `right` while folded (a count). */
  foldedRight?: ReactNode;
}

const NARROW = 768;

export function Card({ title, right, foldKey, children, style, testID, foldAnyWidth, foldedRight }: Props) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const [folded, setFolded] = usePersistentFlag(`fold.${foldKey ?? ''}`);
  const foldable = !!foldKey && (foldAnyWidth || width < NARROW);
  const hidden = foldable && folded;
  const chevron = hidden
    ? { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }
    : { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' };

  return (
    <GlassCard style={style} testID={testID}>
      <View style={[styles.head, { gap: t.space.sm }, !hidden && { marginBottom: t.space.md }]}>
        {foldAnyWidth ? (
          // The title folds too (a bigger target than the chevron).
          <Pressable accessible={false} onPress={() => setFolded(!hidden)} style={{ flex: 1 }}>
            <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]} numberOfLines={1}>
              {title}
            </Text>
          </Pressable>
        ) : (
          <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink, flex: 1 }]} numberOfLines={1}>
            {title}
          </Text>
        )}
        {hidden && foldedRight !== undefined ? foldedRight : right}
        {foldable && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${hidden ? 'Unfold' : 'Fold'} ${title}`}
            onPress={() => setFolded(!hidden)}
            hitSlop={8}
            style={({ pressed }) => [styles.chevron, { backgroundColor: t.glass2, borderColor: t.edge }, shrink(pressed)]}
          >
            <SymbolView name={chevron as never} tintColor={t.mute} size={14} />
          </Pressable>
        )}
      </View>
      {!hidden && children}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center' },
  chevron: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
