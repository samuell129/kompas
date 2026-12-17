// The capture box on Home: one line saves a thought to the Inbox. Enter saves on the PC,
// Shift+Enter starts a new line; Return saves on the phone. A pasted link saves its url too.
// useCapture is shared with the Inbox's own capture box.
import type React from 'react';
import { useCallback, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View, type TextInputKeyPressEvent } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useNotesService } from '../notes/NotesContext';
import { asLink } from '../inbox/link';
import type { FileRecord } from '../model/types';
import { useFocusOnActive } from './useFocusOnActive';
import { GlassCard } from './glass';
import { onShortcut } from './shortcuts';
import { Button, TextField } from './controls';
import { useTheme } from './useTheme';

/** What every capture box says (Home, Inbox, the PC bar): where the text goes. */
export const CAPTURE_PLACEHOLDER = 'Capture to Inbox…';

/** Text, submit and the "Not saved: …" message of a capture box. A failed save keeps the text. */
export function useCapture(onSaved?: (r: FileRecord) => void) {
  const service = useNotesService();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(false);

  const submit = async () => {
    const value = text;
    if (!value.trim() || saving.current) return;
    saving.current = true;
    setError(null);
    try {
      const url = asLink(value);
      const saved = await service.createIdea(url ?? value, url ? { url } : undefined);
      onSaved?.(saved);
    } catch (e) {
      console.warn('Saving idea failed', e); // keep the text so nothing is lost
      setError(`Not saved: ${e instanceof Error ? e.message : String(e)}`);
      return;
    } finally {
      saving.current = false;
    }
    setText((cur) => (cur === value ? '' : cur));
  };

  const onKeyPress = (e: TextInputKeyPressEvent) => {
    const ev = e as unknown as { nativeEvent: { key: string; shiftKey?: boolean }; preventDefault?: () => void };
    if (Platform.OS === 'web' && ev.nativeEvent.key === 'Enter' && !ev.nativeEvent.shiftKey) {
      ev.preventDefault?.();
      submit();
    }
  };

  return { text, setText, submit, onKeyPress, error };
}

export function CaptureError({ error }: { error: string | null }) {
  const t = useTheme();
  return error ? <Text style={{ color: t.danger }}>{error}</Text> : null;
}

/** `onSaved`: the saved idea, for the page's "Saved to Inbox · Undo" toast. */
export function CaptureBox({ autoFocus, onSaved }: { autoFocus?: boolean; onSaved?: (r: FileRecord) => void }) {
  const { text, setText, submit, onKeyPress, error } = useCapture(onSaved);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  // PC: / or Ctrl/⌘+K puts the cursor here.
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
        onKeyPress={onKeyPress}
        placeholder={CAPTURE_PLACEHOLDER}
        returnKeyType="done"
        style={styles.field}
      />
      <CaptureError error={error} />
      {text.trim() ? (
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
  saveRow: { flexDirection: 'row', justifyContent: 'flex-end' },
});
