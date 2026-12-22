// Removing a small item (a list row, a checklist item, a milestone, a budget row) with Undo: the row
// turns into "<label> removed, Undo" for 5 s, and only then is the remove saved. Leaving the screen
// saves it at once. Several rows can wait at the same time.
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { useTheme } from './useTheme';
import { registerUndo } from './shortcuts';
import { useRise } from './motion';

export const UNDO_MS = 5000;

type Job = { commit: () => void; timer: ReturnType<typeof setTimeout> };

export function usePendingRemove() {
  const [ids, setIds] = useState<string[]>([]);
  const jobs = useRef(new Map<string, Job>());

  const finish = useCallback((id: string, save: boolean) => {
    const job = jobs.current.get(id);
    if (!job) return;
    clearTimeout(job.timer);
    jobs.current.delete(id);
    if (save) job.commit();
    setIds((xs) => xs.filter((x) => x !== id));
  }, []);

  // Leaving the screen: the removes still waiting happen now.
  useEffect(() => {
    const waiting = jobs.current;
    return () => {
      for (const job of waiting.values()) {
        clearTimeout(job.timer);
        job.commit();
      }
      waiting.clear();
    };
  }, []);

  return {
    /** True while the row shows "removed, Undo". */
    removing: (id: string) => ids.includes(id),
    /** Starts the 5 s; `commit` saves the remove when it ends. */
    remove: (id: string, commit: () => void) => {
      if (jobs.current.has(id)) return;
      jobs.current.set(id, { commit, timer: setTimeout(() => finish(id, true), UNDO_MS) });
      setIds((xs) => [...xs, id]);
    },
    undo: (id: string) => finish(id, false),
  };
}

export function RemovedRow({ label, onUndo }: { label: string; onUndo: () => void }) {
  const t = useTheme();
  const move = useRise();
  // PC: Ctrl/⌘+Z undoes the newest removed row too.
  const undoRef = useRef(onUndo);
  useEffect(() => {
    undoRef.current = onUndo;
  });
  useEffect(() => registerUndo(() => undoRef.current()), []);
  return (
    <View style={[styles.row, move]}>
      <Text numberOfLines={1} style={[t.type.small, { color: t.mute, flexShrink: 1 }]}>{`${label} removed`}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Undo removing ${label}`} hitSlop={8} onPress={onUndo}>
        <Text style={[t.type.small, { color: t.link, fontWeight: '700' }]}>Undo</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 36 },
});
