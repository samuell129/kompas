import { Pressable, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { useSyncStatus } from '../sync/syncStatus';
import { useTheme } from './useTheme';

// "N conflicts" line shown on Inbox and Notes so conflicts are noticed even after a background save.
export function ConflictBanner() {
  const t = useTheme();
  const router = useRouter();
  const { conflicts } = useSyncStatus();
  if (conflicts <= 0) return null;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push('/conflicts')}
      style={{ backgroundColor: t.card, borderColor: t.border, borderWidth: 1, borderRadius: 10, marginHorizontal: 12, marginBottom: 8, padding: 10 }}>
      <Text style={{ color: t.danger }}>{`${conflicts} ${conflicts === 1 ? 'conflict' : 'conflicts'} — tap to resolve`}</Text>
    </Pressable>
  );
}
