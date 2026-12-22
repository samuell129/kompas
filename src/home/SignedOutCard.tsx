// Home's word that this device is signed out: nothing reaches OneDrive until it is signed in again.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNotesStore } from '../notes/NotesContext';
import { useSyncStatus } from '../sync/syncStatus';
import { Button } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';

/** Files with changes OneDrive doesn't have yet. */
function useUnsent(): number {
  const store = useNotesStore();
  const [count, setCount] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const n = (await store.getAll()).filter((r) => r.dirty || r.deleted || r.pendingRename !== null).length;
      if (alive) setCount(n);
    };
    void load();
    const off = store.subscribe(() => void load());
    return () => {
      alive = false;
      off();
    };
  }, [store]);
  return count;
}

export function SignedOutCard({ onSignIn }: { onSignIn: () => void }) {
  const { status } = useSyncStatus();
  // Each try to sync says "syncing" for a moment: the card stays through it.
  const [out, setOut] = useState(status === 'signed-out');
  if (status !== 'syncing' && out !== (status === 'signed-out')) setOut(status === 'signed-out');
  return out ? <Card onSignIn={onSignIn} /> : null;
}

function Card({ onSignIn }: { onSignIn: () => void }) {
  const t = useTheme();
  const n = useUnsent();
  return (
    <GlassCard style={[styles.card, { gap: t.space.sm }]} testID="signed-out">
      <View style={styles.text}>
        <Text style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>Signed out</Text>
        <Text style={[t.type.small, { color: t.mute }]}>
          {n === 0 ? 'New changes will stay only on this device.' : `${n} ${n === 1 ? 'change is' : 'changes are'} only on this device.`}
        </Text>
      </View>
      <Button label="Sign in" onPress={onSignIn} />
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  text: { flexGrow: 1, flexShrink: 1, flexBasis: 180, gap: 2 },
});
