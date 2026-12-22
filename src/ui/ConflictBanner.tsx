import { Pressable, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { useSyncStatus } from '../sync/syncStatus';
import { useTheme } from './useTheme';
import { shrink } from './press';

// "N conflicts" banner shown on Inbox and Notes so conflicts are noticed even after a background save.
export function ConflictBanner() {
  const t = useTheme();
  const router = useRouter();
  const { conflicts } = useSyncStatus();
  if (conflicts <= 0) return null;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push('/conflicts')}
      style={({ pressed }) => [
        styles.banner,
        {
          backgroundColor: t.solid ? t.solidCard : t.glass,
          borderColor: t.danger,
          borderRadius: t.radii.inner,
        },
        shrink(pressed),
      ]}
    >
      <Text
        style={{
          color: t.danger,
          fontWeight: '600',
        }}
      >{`${conflicts} ${conflicts === 1 ? 'conflict' : 'conflicts'} — tap to resolve`}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: { borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingVertical: 10 },
});
