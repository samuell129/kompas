// A toast at the bottom with an Undo button. After `ms` (5 s) it ends by itself and calls onDone;
// Undo calls onUndo instead. Either way it calls exactly one of them, once.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useWindowSize } from './useWindowSize';
import { Pressable } from './Pressable';
import { useTheme } from './useTheme';
import { useFocus } from '../focus/FocusProvider';
import { useAbovePill } from '../focus/FocusPill';
import { clearUndo } from './notice';
import { registerUndo } from './shortcuts';
import { FADE_OUT_MS, useRise } from './motion';
import { usePhoneLift } from './phoneRoom';

export function UndoToast({
  message,
  onUndo,
  onDone,
  ms = 5000,
  shared = false,
}: {
  message: string;
  onUndo: () => void;
  onDone: () => void;
  ms?: number;
  /** The app's own toast (NoticeHost). A page's toast takes its place, so the two never overlap. */
  shared?: boolean;
}) {
  const t = useTheme();
  const width = useToastWidth();
  const above = useAbovePill();
  const lift = usePhoneLift();
  // A running focus timer's pill floats where the toast would be: move the toast above it, so Undo stays reachable.
  const pill = !!useFocus()?.state;
  const settled = useRef(false);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  // It fades during its last moments, so it still ends on time and Undo works until then.
  const [leaving, setLeaving] = useState(false);
  const move = useRise(leaving);
  useEffect(() => {
    const id = setTimeout(() => setLeaving(true), ms - FADE_OUT_MS);
    return () => clearTimeout(id);
  }, [ms]);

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
  useEffect(() => {
    if (!shared) clearUndo();
  }, [shared]);

  return (
    <View testID="undo-toast" pointerEvents="box-none" style={[toastStyles.wrap, { bottom: (pill ? above : TOAST_BOTTOM) + lift }]}>
      <View accessibilityRole="alert" style={[toastStyles.toast, width, move, { backgroundColor: t.toast }]}>
        <Text style={[toastStyles.text, { color: t.onToast }]} numberOfLines={1}>
          {message}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Undo" onPress={undo} hitSlop={8}>
          <Text style={[toastStyles.text, { color: t.toastLink, fontWeight: '700', flexShrink: 0 }]}>Undo</Text>
        </Pressable>
      </View>
    </View>
  );
}

export const TOAST_BOTTOM = 110;

/** At most 480, and never wider than the phone: a long name shortens, Undo stays in reach. */
export const useToastWidth = () => ({ maxWidth: Math.min(480, useWindowSize().width - 32) });

export const toastStyles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: 16 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 999,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  text: { fontSize: 15, flexShrink: 1 },
});
