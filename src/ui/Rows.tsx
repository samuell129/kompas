// Lines that open something (Apple redesign, 24 Dec 2026): a small picture, the name, a count and a chevron, in one card
// with thin lines between them. On the PC's sheet the card is flat and the open line is grey.
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { Children, useContext, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { homePicture } from '../settings/sharedSettings';
import { OnSheetContext, useTheme } from './appearance';
import { Card } from './Card';
import { GlassCard, Surface } from './glass';
import { rowPress, shrink } from './press';
import { Pressable } from './Pressable';
import { useSelected } from './selected';

export const ROWS_PAD = { paddingHorizontal: 16, paddingVertical: 2 };

export function Chevron() {
  const t = useTheme();
  return (
    <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' } as never} tintColor={t.mute} size={16} />
  );
}

export function RowPicture({ picture, size = 28 }: { picture: string; size?: number }) {
  return (
    <Image
      accessibilityLabel=""
      source={homePicture(picture)}
      style={{ width: size, height: size, borderRadius: size * 0.24 }}
      contentFit="cover"
    />
  );
}

export function NavRow({
  title,
  picture,
  left,
  sub,
  subWarn,
  warn,
  value,
  id,
  onPress,
  label,
  strong,
  testID,
}: {
  title: string;
  /** A home picture's file name; `left` for anything else. */
  picture?: string;
  left?: ReactNode;
  sub?: string;
  /** Before `sub`, in red: "2 overdue". */
  subWarn?: string;
  /** Before the value, in red. */
  warn?: string;
  value?: ReactNode;
  /** The thing it opens beside the list: its line is grey while open. */
  id?: string;
  onPress: () => void;
  /** What a screen reader says, when the words shown are not enough. */
  label?: string;
  strong?: boolean;
  testID?: string;
}) {
  const t = useTheme();
  const open = useSelected(id);
  const said = [title, warn, typeof value === 'string' ? value : undefined, subWarn, sub].filter(Boolean).join(', ');
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label ?? said}
      accessibilityState={id ? { selected: open } : undefined}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.row,
        (open || hovered) && { backgroundColor: t.glass2 },
        rowPress(pressed, 0),
      ]}
    >
      {picture ? <RowPicture picture={picture} /> : left}
      <View style={styles.words}>
        <Text numberOfLines={2} style={[styles.title, { color: t.ink }, (strong || !!sub) && styles.strong]}>
          {title}
        </Text>
        {(sub || subWarn) && (
          <Text numberOfLines={2} style={[styles.sub, { color: t.mute }]}>
            {subWarn && <Text style={{ color: t.danger }}>{sub ? `${subWarn}, ` : subWarn}</Text>}
            {sub}
          </Text>
        )}
      </View>
      {warn ? (
        <Text numberOfLines={1} style={[styles.value, { color: t.danger }]}>
          {warn}
        </Text>
      ) : null}
      {typeof value === 'string' ? (
        <Text numberOfLines={1} style={[styles.value, { color: t.mute }]}>
          {value}
        </Text>
      ) : (
        value
      )}
      <Chevron />
    </Pressable>
  );
}

/** The lines with a thin line between them. */
export function Lines({ children }: { children: ReactNode }) {
  const t = useTheme();
  return (
    <>
      {Children.toArray(children).map((row, i) => (
        <View key={i} style={i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line }}>
          {row}
        </View>
      ))}
    </>
  );
}

/** The lines in one card; with a title above it when they have one. */
export function RowGroup({
  title,
  right,
  foldKey,
  children,
  testID,
}: {
  title?: string;
  right?: ReactNode;
  foldKey?: string;
  children: ReactNode;
  testID?: string;
}) {
  // On the sheet its title stands level with that of a card beside it.
  const sheet = useContext(OnSheetContext);
  if (title)
    return (
      <Card title={title} right={right} foldKey={foldKey} testID={testID} bodyStyle={sheet ? undefined : ROWS_PAD}>
        <Lines>{children}</Lines>
      </Card>
    );
  return (
    <GlassCard style={ROWS_PAD} testID={testID}>
      <Lines>{children}</Lines>
    </GlassCard>
  );
}

/** The one thing at the top of a page: a large picture, what it is, its name and one line. */
export function Hero({
  picture,
  kicker,
  title,
  sub,
  onPress,
}: {
  picture: string;
  kicker: string;
  title: string;
  sub?: string;
  onPress: () => void;
}) {
  const t = useTheme();
  const inner = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={kicker}
      accessibilityHint={[title, sub].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [styles.hero, shrink(pressed)]}
    >
      <RowPicture picture={picture} size={44} />
      <View style={styles.words}>
        <Text style={[styles.sub, { color: t.mute }]}>{kicker}</Text>
        <Text numberOfLines={2} style={[styles.heroTitle, { color: t.ink }]}>
          {title}
        </Text>
        {!!sub && (
          <Text numberOfLines={2} style={[styles.sub, { color: t.mute }]}>
            {sub}
          </Text>
        )}
      </View>
      <Chevron />
    </Pressable>
  );
  return <HeroBox>{inner}</HeroBox>;
}

/** Grey on the PC's white sheet, a white card on the phone's wallpaper. */
export function HeroBox({ children }: { children: ReactNode }) {
  return useContext(OnSheetContext) ? (
    <Surface style={styles.heroBox}>{children}</Surface>
  ) : (
    <GlassCard style={styles.heroBox}>{children}</GlassCard>
  );
}

const styles = StyleSheet.create({
  // As wide as its lines plus 10 px on each side, so the grey of an open line has a margin of its own.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginHorizontal: -10,
    borderRadius: 12,
  },
  words: { flex: 1, minWidth: 0, gap: 1 },
  title: { fontSize: 16, lineHeight: 21 },
  strong: { fontWeight: '600' },
  sub: { fontSize: 14, lineHeight: 18 },
  value: { fontSize: 16, flexShrink: 0, maxWidth: '55%' },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  heroTitle: { fontSize: 18, lineHeight: 23, fontWeight: '700' },
  heroBox: { paddingVertical: 12, paddingHorizontal: 14 },
});
