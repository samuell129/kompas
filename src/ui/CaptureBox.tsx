// The Inbox's capture box: one line saves a thought to the Inbox. Enter saves on the PC,
// Shift+Enter starts a new line; Return saves on the phone. A pasted link saves its url too.
// Smart capture (Phase 4, C): when the text reads as an event or a task ("zubař zítra 10:00 #family"),
// a button under it (or Ctrl+Enter) makes that now; Enter still saves it to the Inbox.
// useCapture is shared with the PC bar's capture box.
import type React from 'react';
import { useCallback, useMemo, useRef } from 'react';
import { Platform, StyleSheet, Text, TextInput, View, type TextInputKeyPressEvent } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { readCapture, readingLabel } from '../capture/read';
import { useMakeFromCapture, type Made } from '../capture/useMakeFromCapture';
import type { FileRecord } from '../model/types';
import { useFocusOnActive } from './useFocusOnActive';
import { CAPTURE_PLACEHOLDER, CaptureError, useCapture } from './useCapture';
import { GlassCard } from './glass';
import { onShortcut } from './shortcuts';
import { Button, TextField } from './controls';
import { useTheme } from './useTheme';

/** Under a capture box, what the text reads as (smart capture, option C): a button that makes the
 *  event or task now, Ctrl+Enter on the PC, and a reminder that Enter still goes to the Inbox. */
function MakeLine({ label, as, disabled, onMake }: { label: string; as: 'event' | 'task'; disabled: boolean; onMake: () => void }) {
  const t = useTheme();
  return (
    <View style={styles.makeRow}>
      <Button label={`Make ${as}: ${label}`} onPress={onMake} disabled={disabled} />
      {Platform.OS === 'web' && <Text style={[t.type.small, { color: t.mute }]}>Ctrl+Enter</Text>}
      <View style={{ flex: 1 }} />
      <Text style={[t.type.small, { color: t.mute }]}>Enter: to Inbox</Text>
    </View>
  );
}

/** `onSaved`: the saved idea, for the page's "Saved to Inbox, Undo" toast. `onMade`: an event or
 *  task made from the text, for the page's toast with Undo. `tall`: the Inbox's taller box. */
export function CaptureBox({
  autoFocus,
  tall,
  onSaved,
  onMade,
}: {
  autoFocus?: boolean;
  tall?: boolean;
  onSaved?: (r: FileRecord) => void;
  onMade?: (m: Made) => void;
}) {
  const { text, setText, submit, onKeyPress, error, setError } = useCapture(onSaved);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const { makesAs, make } = useMakeFromCapture();
  const reading = useMemo(() => readCapture(text, new Date()), [text]);
  const as = makesAs(reading);
  const canMake = !!as && reading.title !== '';
  const making = useRef(false);
  const makeNow = async () => {
    if (!canMake || making.current) return;
    making.current = true;
    setError(null);
    try {
      const made = await make(reading);
      setText('');
      onMade?.(made);
    } catch (e) {
      setError(`Not made: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      making.current = false;
    }
  };
  const keyPress = (e: TextInputKeyPressEvent) => {
    const ev = e as unknown as { nativeEvent: { key: string; ctrlKey?: boolean; metaKey?: boolean }; preventDefault?: () => void };
    if (ev.nativeEvent.key === 'Enter' && (ev.nativeEvent.ctrlKey || ev.nativeEvent.metaKey)) {
      ev.preventDefault?.();
      void makeNow();
      return;
    }
    onKeyPress(e);
  };
  // PC: / puts the cursor here.
  // Only while this screen is the one showing (tabs stay mounted).
  useFocusEffect(useCallback(() => onShortcut('capture', () => inputRef.current?.focus()), []));

  useFocusEffect(
    useCallback(() => {
      if (!autoFocus) return;
      const id = setTimeout(() => inputRef.current?.focus(), 0);
      return () => clearTimeout(id);
    }, [autoFocus]),
  );
  useFocusOnActive(() => {
    if (autoFocus) inputRef.current?.focus();
  });

  return (
    <GlassCard style={styles.card}>
      <TextField
        ref={inputRef}
        autoFocus={autoFocus}
        multiline
        submitBehavior="submit"
        value={text}
        onChangeText={setText}
        onSubmitEditing={submit}
        onKeyPress={keyPress}
        placeholder={CAPTURE_PLACEHOLDER}
        returnKeyType="done"
        style={[styles.field, tall && styles.tall]}
      />
      <CaptureError error={error} />
      {as ? (
        <MakeLine label={readingLabel(reading)} as={as} disabled={!canMake} onMake={() => void makeNow()} />
      ) : text.trim() ? (
        <View style={styles.saveRow}>
          <Button label="Save" onPress={submit} />
        </View>
      ) : null}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  field: { minHeight: 64, maxHeight: 200, textAlignVertical: 'top' },
  tall: { minHeight: 88, maxHeight: 220 },
  saveRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  makeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
});
