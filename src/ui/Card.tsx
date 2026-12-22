// The glass card of the Home mockup: a title row (with an optional right-hand part) over its content.
// With foldKey, a round chevron folds it on narrow windows (any width with foldAnyWidth); the choice is remembered on this device.
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useWindowSize } from './useWindowSize';
import { Pressable } from './Pressable';
import { SymbolView } from 'expo-symbols';
import { GlassCard, useControlFill } from './glass';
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

/** Whether a card is folded, remembered on this device; only narrow windows fold unless `anyWidth`. */
export function useFold(foldKey?: string, anyWidth?: boolean) {
  const { width } = useWindowSize();
  const [folded, setFolded] = usePersistentFlag(`fold.${foldKey ?? ''}`);
  const foldable = !!foldKey && (anyWidth || width < NARROW);
  const hidden = foldable && folded;
  return { foldable, hidden, toggle: () => setFolded(!hidden) };
}

export function FoldButton({ title, hidden, onPress }: { title: string; hidden: boolean; onPress: () => void }) {
  const t = useTheme();
  const fill = useControlFill();
  const chevron = hidden
    ? { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }
    : { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${hidden ? 'Unfold' : 'Fold'} ${title}`}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.chevron, { backgroundColor: fill, borderColor: t.edge }, shrink(pressed)]}
    >
      <SymbolView name={chevron as never} tintColor={t.mute} size={14} />
    </Pressable>
  );
}

export function Card({ title, right, foldKey, children, style, testID, foldAnyWidth, foldedRight }: Props) {
  const t = useTheme();
  const { foldable, hidden, toggle } = useFold(foldKey, foldAnyWidth);

  return (
    <GlassCard style={style} testID={testID}>
      <View style={[styles.head, { gap: t.space.sm }, !hidden && { marginBottom: t.space.md }]}>
        {foldAnyWidth ? (
          // The title folds too (a bigger target than the chevron, which is the one for the keyboard).
          <Pressable accessible={false} tabIndex={-1} onPress={toggle} style={{ flex: 1 }}>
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
        {foldable && <FoldButton title={title} hidden={hidden} onPress={toggle} />}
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
