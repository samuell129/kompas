// The capture box on Home: one line saves a thought to the Inbox. Enter saves on the PC,
// Shift+Enter starts a new line; Return saves on the phone.
import type React from 'react';
import { useCallback, useRef, useState } from 'react';
import { Platform, StyleSheet, TextInput, View, type TextInputKeyPressEvent } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useNotesService } from '../notes/NotesContext';
import { useFocusOnActive } from './useFocusOnActive';
import { GlassCard } from './glass';
import { Button, TextField } from './controls';

export function CaptureBox({ autoFocus }: { autoFocus?: boolean }) {
  const service = useNotesService();
  const [text, setText] = useState('');
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const saving = useRef(false);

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

  const submit = async () => {
    const value = text;
    if (!value.trim() || saving.current) return;
    saving.current = true;
    try {
      await service.createIdea(value);
    } catch (e) {
      console.warn('Saving idea failed', e); // keep the text so nothing is lost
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
        placeholder="Capture a thought, task or event…"
        returnKeyType="done"
        style={styles.field}
      />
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
