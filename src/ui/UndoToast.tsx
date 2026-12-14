// A toast at the bottom with an Undo button. After `ms` (5 s) it ends by itself and calls onDone;
// Undo calls onUndo instead. Either way it calls exactly one of them, once.
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from './useTheme';
import { useFocus } from '../focus/FocusProvider';
import { TOAST_ABOVE_PILL } from '../focus/FocusPill';
import { registerUndo } from './shortcuts';

export function UndoToast({
  message,
  onUndo,
  onDone,
  ms = 5000,
}: {
  message: string;
  onUndo: () => void;
  onDone: () => void;
  ms?: number;
}) {
  const t = useTheme();
  // A running focus timer's pill floats where the toast would be: move the toast above it, so Undo stays reachable.
  const pill = !!useFocus()?.state;
  const settled = useRef(false);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    const id = setTimeout(() => {
      if (settled.current) return;
      settled.current = true;
      done.current();
    }, ms);
    return () => clearTimeout(id);
  }, [ms]);

  const undo = () => {
    if (settled.current) return;
    settled.current = true;
    onUndo();
  };
  // PC: Ctrl/⌘+Z does the same while the toast shows.
  const undoRef = useRef(undo);
  useEffect(() => {
    undoRef.current = undo;
  });
  useEffect(() => registerUndo(() => undoRef.current()), []);

  return (
    <View testID="undo-toast" pointerEvents="box-none" style={[styles.wrap, pill && { bottom: TOAST_ABOVE_PILL }]}>
      <View accessibilityRole="alert" style={[styles.toast, { backgroundColor: t.dark ? '#f5f5f7' : '#1d1d1f' }]}>
        <Text style={[styles.text, { color: t.dark ? '#1d1d1f' : '#f5f5f7' }]} numberOfLines={1}>
          {message}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Undo" onPress={undo} hitSlop={8}>
          <Text style={[styles.text, { color: t.dark ? '#0066cc' : '#2997ff', fontWeight: '700' }]}>Undo</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 110, alignItems: 'center', paddingHorizontal: 16 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 999,
    maxWidth: 480,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  text: { fontSize: 15, flexShrink: 1 },
});
