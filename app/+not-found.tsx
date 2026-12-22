// An address that leads nowhere.
import { Stack, useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/src/ui/controls';
import { useTheme } from '@/src/ui/useTheme';

export default function NotFoundScreen() {
  const t = useTheme();
  const router = useRouter();
  return (
    <>
      <Stack.Screen options={{ title: 'Not found', headerTitle: '' }} />
      <View style={[styles.container, { gap: t.space.lg }]}>
        <Text accessibilityRole="header" style={[t.type.section, { color: t.onWall, textAlign: 'center' }]}>
          This page doesn’t exist.
        </Text>
        <Button label="Go to Home" onPress={() => router.replace('/')} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
});
