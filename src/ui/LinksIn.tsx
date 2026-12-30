// Web addresses in a field's text, shown under it as links you can tap (owner, 20 Dec: "make websites
// clickable"). A text field can't hold a link itself, so the addresses it holds are repeated here.
import { Linking, StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { useTheme } from './useTheme';
import { shrink } from './press';

/** The http(s) and www. addresses in a text, in order, each once (www. ones with https:// in front); a full stop, comma or bracket after one is not part of it. */
export function findLinks(text: string): string[] {
  const found = text.match(/(?:https?:\/\/|\bwww\.(?=[^\s.@]+\.\w))[^\s<>"'`]+/gi) ?? [];
  return [...new Set(found.map((u) => u.replace(/[.,;:!?)\]}]+$/, '').replace(/^www\./i, 'https://$&')))];
}

const shown = (url: string) => url.replace(/^https?:\/\//i, '').replace(/\/$/, '');

export function LinksIn({ text }: { text: string }) {
  const t = useTheme();
  const links = findLinks(text);
  if (!links.length) return null;
  return (
    <View style={styles.row}>
      {links.map((u) => (
        <Pressable
          key={u}
          accessibilityRole="link"
          accessibilityLabel={`Open ${shown(u)}`}
          hitSlop={6}
          onPress={() => void Linking.openURL(u).catch(() => undefined)}
          style={({ pressed }) => [styles.link, shrink(pressed)]}
        >
          <Text numberOfLines={1} style={[t.type.small, { color: t.link, fontWeight: '600' }]}>
            {`${shown(u)} ↗`}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 4 },
  link: { maxWidth: '100%', minHeight: 24, justifyContent: 'center' },
});
