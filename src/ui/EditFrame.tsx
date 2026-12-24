// A page's cards while they are being rearranged (Edit Home): each in a dashed frame
// with Move earlier, Move later and Hide above it; a hidden one is a thin row with Show. Money's
// Rearrange has lines instead of cards.
import type { ReactNode } from 'react';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { shrink } from './press';
import { useTheme } from './useTheme';

function Arrows({ name, vertical, onMove }: { name: string; vertical: boolean; onMove: (by: -1 | 1) => void }) {
  const t = useTheme();
  const icon = (ios: string, web: string, label: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.icon, { backgroundColor: t.control, borderColor: t.edge }, shrink(pressed)]}
    >
      <SymbolView name={{ ios, android: web, web } as never} tintColor={t.link} size={16} />
    </Pressable>
  );
  return (
    <>
      {icon(vertical ? 'arrow.up' : 'arrow.left', vertical ? 'arrow_upward' : 'arrow_back', `Move ${name} earlier`, () => onMove(-1))}
      {icon(vertical ? 'arrow.down' : 'arrow.right', vertical ? 'arrow_downward' : 'arrow_forward', `Move ${name} later`, () => onMove(1))}
    </>
  );
}

/** One line of a list while it is being rearranged (Money). */
export function EditRow({
  name,
  onMove,
  onHide,
  testID,
}: {
  name: string;
  onMove: (by: -1 | 1) => void;
  onHide: () => void;
  testID?: string;
}) {
  const t = useTheme();
  return (
    <View testID={testID} style={styles.row}>
      <Text numberOfLines={1} style={[styles.rowName, { color: t.ink }]}>
        {name}
      </Text>
      <Arrows name={name} vertical onMove={onMove} />
      <Pressable accessibilityRole="button" accessibilityLabel={`Hide ${name}`} hitSlop={8} onPress={onHide}>
        <Text style={[styles.rowName, { color: t.link, fontWeight: '600' }]}>Hide</Text>
      </Pressable>
    </View>
  );
}

export function EditFrame({
  name,
  fill,
  vertical,
  onMove,
  onHide,
  children,
}: {
  name: string;
  fill?: boolean;
  /** One column: earlier is up, later is down. */
  vertical: boolean;
  /** Left out when the card has nowhere to go: no arrows. */
  onMove?: (by: -1 | 1) => void;
  onHide: () => void;
  children: ReactNode;
}) {
  const t = useTheme();
  return (
    <View style={[styles.frame, { borderColor: t.fill, gap: t.space.sm }, fill && { flex: 1 }]}>
      <View style={[styles.bar, { gap: t.space.sm }]}>
        {onMove && <Arrows name={name} vertical={vertical} onMove={onMove} />}
        <View style={{ flex: 1 }} />
        <Pressable accessibilityRole="button" accessibilityLabel={`Hide ${name}`} hitSlop={6} onPress={onHide}>
          <Text style={[t.type.body, { color: t.onWallLink, fontWeight: '600' }]}>Hide</Text>
        </Pressable>
      </View>
      {children}
    </View>
  );
}

export function HiddenCard({ name, onShow }: { name: string; onShow: () => void }) {
  const t = useTheme();
  return (
    <View style={[styles.frame, styles.hidden, { borderColor: t.edge, gap: t.space.sm }]}>
      <Text style={[t.type.body, { color: t.onWall, fontWeight: '600' }]}>{name}</Text>
      <Text style={[t.type.body, { color: t.onWall2, flex: 1 }]}>hidden</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Show ${name}`} hitSlop={6} onPress={onShow}>
        <Text style={[t.type.body, { color: t.onWallLink, fontWeight: '600' }]}>Show</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 26, padding: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  rowName: { fontSize: 16, flexShrink: 1, marginRight: 'auto' },
  bar: { flexDirection: 'row', alignItems: 'center', minHeight: 34, paddingHorizontal: 6, paddingTop: 2 },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hidden: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
});
