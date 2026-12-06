import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/src/ui/useTheme';

export default function SettingsScreen() {
  const t = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: t.bg }]}>
      <Text style={{ color: t.muted }}>Sign-in and sync come later</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
