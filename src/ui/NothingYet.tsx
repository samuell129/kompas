// A page with nothing in it yet: its picture, what it is for, and the way to begin (Apple redesign, 24 Dec 2026).
import { StyleSheet, Text, View } from 'react-native';
import { RowPicture } from './Rows';
import { TextButton } from './SectionTitle';
import { useTheme } from './useTheme';

export function NothingYet({ picture, text, action }: { picture: string; text: string; action: { label: string; onPress: () => void } }) {
  const t = useTheme();
  return (
    <View style={styles.box}>
      <RowPicture picture={picture} size={88} />
      <Text accessibilityRole="header" aria-level={2} style={[t.type.section, { color: t.onWall, marginTop: 8 }]}>
        Nothing here yet
      </Text>
      <Text style={[styles.text, { color: t.onWall2 }]}>{text}</Text>
      <TextButton label={action.label} onPress={action.onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 48 },
  text: { fontSize: 16, lineHeight: 22, textAlign: 'center', maxWidth: 340 },
});
