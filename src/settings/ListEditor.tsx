// Editors for the shared lists in Settings: journal questions and vitamins (habits have their own,
// HabitsEditor). Each change saves the whole list through settings.update; a failed save says so
// under the card. Text saves when the field loses focus.
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { slug, uniqueId } from '../days/dayFields';
import { useSettings } from '../notes/NotesContext';
import { Button, TextField } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import type { SharedSettings } from './sharedSettings';
import { useSharedSettings } from './useSharedSettings';

/** Saves part of the shared settings; `error` is "Not saved: …" after a failure. */
export function useSaveSettings() {
  const settings = useSettings();
  const [error, setError] = useState<string | null>(null);
  const save = (patch: Partial<SharedSettings>) => {
    setError(null);
    settings.update(patch).catch((e: unknown) => {
      console.warn('Saving settings failed', e);
      setError(`Not saved: ${e instanceof Error ? e.message : String(e)}`);
    });
  };
  return { save, error };
}

/** A text box that keeps what is typed and calls onSave (trimmed, only when changed) on blur or Enter. */
export function EditText({
  value,
  label,
  placeholder,
  onSave,
  style,
  multiline,
}: {
  value: string;
  label: string;
  placeholder?: string;
  onSave: (text: string) => void;
  style?: object;
  multiline?: boolean;
}) {
  const [text, setText] = useState(value);
  // Follow a value saved elsewhere (another device, a move) — React's pattern for derived state.
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setText(value);
  }
  const commit = () => {
    const next = text.trim();
    if (next && next !== value) onSave(next);
    else setText(value); // an emptied box goes back: removing is its own button
  };
  return (
    <TextField
      accessibilityLabel={label}
      placeholder={placeholder}
      value={text}
      onChangeText={setText}
      onBlur={commit}
      onSubmitEditing={commit}
      multiline={multiline}
      containerStyle={style}
    />
  );
}

/** A small round icon button (↑ ↓ ×). */
export function IconButton({ label, glyph, onPress, disabled }: { label: string; glyph: string; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.icon,
        { backgroundColor: t.glass2, borderColor: t.line },
        (pressed || disabled) && { opacity: disabled ? 0.3 : 0.6 },
      ]}>
      <Text style={{ color: t.ink, fontSize: 15, fontWeight: '600' }}>{glyph}</Text>
    </Pressable>
  );
}

export function move<T>(list: T[], i: number, by: number): T[] {
  const j = i + by;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

export function EditorCard({ title, hint, error, children }: { title: string; hint?: string; error: string | null; children: ReactNode }) {
  const t = useTheme();
  return (
    <GlassCard style={{ gap: 12 }}>
      <View style={{ gap: 2 }}>
        <Text accessibilityRole="header" style={[t.type.section, { color: t.ink }]}>
          {title}
        </Text>
        {hint ? <Text style={[t.type.small, { color: t.mute }]}>{hint}</Text> : null}
      </View>
      {children}
      {error ? <Text style={{ color: t.danger }}>{error}</Text> : null}
    </GlassCard>
  );
}

/** Text entry plus an Add button; clears after adding. */
export function AddRow({ label, button, onAdd }: { label: string; button: string; onAdd: (text: string) => void }) {
  const [text, setText] = useState('');
  const add = () => {
    const next = text.trim();
    if (!next) return;
    onAdd(next);
    setText('');
  };
  return (
    <View style={styles.row}>
      <TextField
        accessibilityLabel={label}
        placeholder={label}
        value={text}
        onChangeText={setText}
        onSubmitEditing={add}
        containerStyle={{ flex: 1 }}
      />
      <Button label={button} variant="secondary" onPress={add} />
    </View>
  );
}

export function JournalQuestionsEditor() {
  const { journalQuestions: list } = useSharedSettings();
  const { save, error } = useSaveSettings();
  const put = (journalQuestions: typeof list) => save({ journalQuestions });
  return (
    <EditorCard title="Journal questions" hint="Answers stay with their question when you reword it." error={error}>
      {list.map((q, i) => (
        <View key={q.id} style={styles.row}>
          <EditText
            value={q.text}
            label={`Question ${i + 1}`}
            multiline
            style={{ flex: 1 }}
            onSave={(text) => put(list.map((x) => (x.id === q.id ? { ...x, text } : x)))}
          />
          <IconButton label={`Move question ${i + 1} up`} glyph="↑" disabled={i === 0} onPress={() => put(move(list, i, -1))} />
          <IconButton label={`Move question ${i + 1} down`} glyph="↓" disabled={i === list.length - 1} onPress={() => put(move(list, i, 1))} />
          <IconButton label={`Remove question ${i + 1}`} glyph="×" onPress={() => put(list.filter((x) => x.id !== q.id))} />
        </View>
      ))}
      <AddRow
        label="New question"
        button="Add question"
        onAdd={(text) => put([...list, { id: uniqueId(slug(text).slice(0, 24), list.map((x) => x.id)), text }])}
      />
    </EditorCard>
  );
}

export function VitaminsEditor() {
  const { vitamins: list } = useSharedSettings();
  const { save, error } = useSaveSettings();
  const put = (vitamins: string[]) => save({ vitamins });
  return (
    <EditorCard title="Vitamins" hint="Ticks are kept by name: a renamed vitamin starts with empty days." error={error}>
      {list.map((v, i) => (
        <View key={`${v}-${i}`} style={styles.row}>
          <EditText value={v} label={`Vitamin ${v}`} style={{ flex: 1 }} onSave={(text) => put(list.map((x, j) => (j === i ? text : x)))} />
          <IconButton label={`Move ${v} up`} glyph="↑" disabled={i === 0} onPress={() => put(move(list, i, -1))} />
          <IconButton label={`Move ${v} down`} glyph="↓" disabled={i === list.length - 1} onPress={() => put(move(list, i, 1))} />
          <IconButton label={`Remove ${v}`} glyph="×" onPress={() => put(list.filter((_, j) => j !== i))} />
        </View>
      ))}
      <AddRow label="New vitamin" button="Add vitamin" onAdd={(text) => !list.includes(text) && put([...list, text])} />
    </EditorCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
