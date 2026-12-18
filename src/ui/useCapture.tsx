// The text, submit and error of a capture box (the Inbox's and the PC bar's): Enter saves on the PC,
// Shift+Enter starts a new line; a pasted link saves its url too. Kept apart from CaptureBox so the PC
// bar does not load the calendar code that smart capture needs.
import { useRef, useState } from 'react';
import { Platform, Text, type TextInputKeyPressEvent } from 'react-native';
import { useNotesService } from '../notes/NotesContext';
import { asLink } from '../inbox/link';
import type { FileRecord } from '../model/types';
import { useTheme } from './useTheme';

/** What every capture box says (Inbox, the PC bar): where the text goes. */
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

  return { text, setText, submit, onKeyPress, error, setError };
}

export function CaptureError({ error }: { error: string | null }) {
  const t = useTheme();
  return error ? <Text style={{ color: t.danger }}>{error}</Text> : null;
}
