// The right column while nothing is open.
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from './appearance';

export function EmptyDetail({ text }: { text: string }) {
  const t = useTheme();
  return (
    <View style={styles.box}>
      <Text style={[styles.text, { color: t.mute }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  text: { fontSize: 16, textAlign: 'center' },
});
