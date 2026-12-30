// Whether your changes are safe, on the phone's Home (the PC has it in the window's bar). It shows only what matters:
// it turns while a change of yours is saved, becomes a tick and goes away. Offline, signed out, an error or a conflict
// stays, also while a sync tries again. The check every minute shows nothing.
import { useEffect, useState } from 'react';
import { SymbolView } from 'expo-symbols';
import { View, type ViewStyle } from 'react-native';
import { syncLabel } from '../sync/syncLabel';
import { useSyncStatus } from '../sync/syncStatus';
import { useReducedMotion, useTheme } from '../ui/appearance';
import { usePop, useTurn } from '../ui/motion';
import { symbol, type Glyph } from '../ui/phoneTop';
import { Pressable } from '../ui/Pressable';
import { shrink } from '../ui/press';

const TICK_MS = 2000;
/** The light theme's green is too pale for a thin icon on white. */
const GREEN = '#248a3d';

export function SyncIcon({ onOpen }: { onOpen: () => void }) {
  const t = useTheme();
  const s = useSyncStatus();
  const turn = useTurn();
  const still = useReducedMotion();
  // How the last sync ended; each new try says "syncing" for a moment.
  const [last, setLast] = useState(s.status);
  const [saving, setSaving] = useState(s.saving);
  const [ticks, setTicks] = useState(0);
  if (s.status !== 'syncing' && s.status !== last) setLast(s.status);
  if (s.saving !== saving) {
    setSaving(s.saving);
    if (saving && s.status === 'ok') setTicks((n) => n + 1);
  }
  useEffect(() => {
    if (!ticks) return;
    const id = setTimeout(() => setTicks(0), TICK_MS);
    return () => clearTimeout(id);
  }, [ticks]);

  const trouble = s.conflicts > 0 || last === 'offline' || last === 'signed-out' || last === 'error';
  const state = trouble ? 'trouble' : s.saving ? 'saving' : ticks ? 'saved' : null;
  const pop = usePop(state === 'saved');
  if (!state) return null;
  const { text, tone } = syncLabel({ status: last, conflicts: s.conflicts });
  const look: Record<typeof state, { label: string; icon: Glyph; color: string }> = {
    saving: { label: 'Saving', icon: ['progress_activity', 'arrow.triangle.2.circlepath'], color: t.mute },
    saved: { label: 'Synced', icon: ['check_circle', 'checkmark.circle'], color: t.dark ? t.success : GREEN },
    trouble: {
      label: text,
      icon: tone === 'bad' ? ['error', 'exclamationmark.circle'] : ['cloud_off', 'icloud.slash'],
      color: tone === 'bad' ? t.danger : t.mute,
    },
  };
  const { label, icon, color } = look[state];
  return (
    <Pressable
      testID="sync-icon"
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onOpen}
      style={({ pressed }) => [box, shrink(pressed)]}
    >
      <View key={state} style={state === 'saving' && !still ? turn : pop}>
        <SymbolView name={symbol(icon)} tintColor={color} size={22} />
      </View>
    </Pressable>
  );
}

const box: ViewStyle = { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' };
