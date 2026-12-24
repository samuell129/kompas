// The glass card of the Home mockup: a title row (with an optional right-hand part) over its content.
// On the wallpaper the title stands above the card, inside another card or on the PC's sheet in it.
// With foldKey, a small chevron folds it on narrow windows (any width with foldAnyWidth); the choice is remembered on this device.
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useWindowSize } from './useWindowSize';
import { Pressable } from './Pressable';
import { SymbolView } from 'expo-symbols';
import { GlassCard, useOnCard } from './glass';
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
  /** The card itself, under its title. */
  bodyStyle?: StyleProp<ViewStyle>;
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
  const chevron = hidden
    ? { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }
    : { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${hidden ? 'Unfold' : 'Fold'} ${title}`}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.chevron, shrink(pressed)]}
    >
      <SymbolView name={chevron as never} tintColor={t.onWall2} size={18} />
    </Pressable>
  );
}

export function Card({ title, right, foldKey, children, style, testID, foldAnyWidth, foldedRight, bodyStyle }: Props) {
  const t = useTheme();
  const { foldable, hidden, toggle } = useFold(foldKey, foldAnyWidth);
  const inside = useOnCard();
  const ink = { color: inside ? t.ink : t.onWall };

  const head = (
    <View
      style={[styles.head, { gap: t.space.sm }, !hidden && { marginBottom: inside ? t.space.md : t.space.sm }, !inside && styles.above]}
    >
      {foldAnyWidth ? (
        // The title folds too (a bigger target than the chevron, which is the one for the keyboard).
        <Pressable accessible={false} tabIndex={-1} onPress={toggle} style={styles.title}>
          <Text {...SECTION_HEADING} style={[t.type.section, ink]} numberOfLines={1}>
            {title}
          </Text>
        </Pressable>
      ) : (
        <Text {...SECTION_HEADING} style={[t.type.section, ink, styles.title]} numberOfLines={inside ? 1 : 2}>
          {title}
        </Text>
      )}
      {foldable && <FoldButton title={title} hidden={hidden} onPress={toggle} />}
      <View style={styles.end}>{hidden && foldedRight !== undefined ? foldedRight : right}</View>
    </View>
  );
  if (inside)
    return (
      <GlassCard style={[style, bodyStyle]} testID={testID}>
        {head}
        {!hidden && children}
      </GlassCard>
    );
  return (
    <View style={style} testID={testID}>
      {head}
      {!hidden && <GlassCard style={[styles.body, bodyStyle]}>{children}</GlassCard>}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center' },
  title: { flexShrink: 1 },
  end: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center' },
  above: { minHeight: 32, marginTop: 8, paddingHorizontal: 4 },
  body: { flexGrow: 1 },
  chevron: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
