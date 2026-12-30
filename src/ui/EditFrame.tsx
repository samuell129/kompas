// A page's cards while they are being rearranged (Edit Home): each in a dashed frame
// with Hide and a handle (Reorder) above it; a hidden one is a thin row with Show. Money's
// Rearrange has lines instead of cards.
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { Grip, ReorderRow } from './Reorder';
import { useTheme } from './useTheme';

/** One line of a list while it is being rearranged (Money). */
export function EditRow({
  id,
  name,
  first,
  last,
  onHide,
  testID,
}: {
  id: string;
  name: string;
  first: boolean;
  last: boolean;
  onHide: () => void;
  testID?: string;
}) {
  const t = useTheme();
  return (
    <ReorderRow id={id} paper={t.solidCard}>
      <View testID={testID} style={styles.row}>
        <Text numberOfLines={1} style={[styles.rowName, { color: t.ink }]}>
          {name}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Hide ${name}`} hitSlop={8} onPress={onHide}>
          <Text style={[styles.rowName, { color: t.link, fontWeight: '600' }]}>Hide</Text>
        </Pressable>
        <Grip id={id} name={name} first={first} last={last} />
      </View>
    </ReorderRow>
  );
}

export function EditFrame({
  id,
  name,
  first,
  last,
  onHide,
  children,
}: {
  id: string;
  name: string;
  /** Both: the card stands alone and has nowhere to go, so it has no handle. */
  first: boolean;
  last: boolean;
  onHide: () => void;
  children: ReactNode;
}) {
  const t = useTheme();
  return (
    <ReorderRow id={id} radius={26}>
      <View style={[styles.frame, { borderColor: t.fill, gap: t.space.sm }]}>
        <View style={[styles.bar, { gap: t.space.sm }]}>
          <View style={{ flex: 1 }} />
          <Pressable accessibilityRole="button" accessibilityLabel={`Hide ${name}`} hitSlop={6} onPress={onHide}>
            <Text style={[t.type.body, { color: t.onWallLink, fontWeight: '600' }]}>Hide</Text>
          </Pressable>
          {!(first && last) && <Grip id={id} name={name} first={first} last={last} />}
        </View>
        {children}
      </View>
    </ReorderRow>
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
  hidden: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
});
