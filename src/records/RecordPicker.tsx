// Choose one record (a note, an Inbox item, a task or a project) by typing part of its title.
// The choice is stored by the record's id; a note or idea that has no id yet gets one when chosen.
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import type { IndexEntry } from '../data/fileIndex';
import { useIndex } from '../data/useIndex';
import { TextField } from '../ui/controls';
import { useTheme } from '../ui/useTheme';
import { useRecords } from './useRecords';
import { tellFailed } from '../ui/notice';
import { rowPress } from '../ui/press';

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** What a record is called: a task's title, a project's name, else the first line of its text. */
export function recordTitle(e: IndexEntry): string {
  if (e.folder === 'tasks' && e.fields.title) return String(e.fields.title);
  if (e.folder === 'projects' && e.fields.name) return String(e.fields.name);
  const line = e.body
    .split('\n')
    .map((l) => l.replace(/^#+\s*/, '').trim())
    .find(Boolean);
  return line ?? String(e.fields.url ?? e.path);
}

export function RecordPicker({
  label,
  value,
  onChange,
  folders,
  filter,
}: {
  label: string;
  value: string | undefined;
  onChange: (id: string | undefined) => void;
  folders: string[];
  /** Narrows the choices further (a task's possible dependencies). */
  filter?: (e: IndexEntry) => boolean;
}) {
  const t = useTheme();
  const records = useRecords();
  const all = useIndex((ix) => ix.all());
  const [query, setQuery] = useState('');
  const candidates = useMemo(
    () =>
      all.filter((e) => folders.includes(e.folder) && e.fields.archived !== true && e.fields.conflictOf == null && (!filter || filter(e))),
    [all, folders, filter],
  );
  const chosen = value ? all.find((e) => e.fields.id === value) : undefined;
  const q = fold(query.trim());
  const results = q ? candidates.filter((e) => fold(recordTitle(e)).includes(q)).slice(0, 6) : [];

  const choose = async (e: IndexEntry) => {
    setQuery('');
    const id = e.fields.id ? String(e.fields.id) : await records.ensureId(e.localId);
    onChange(id);
  };

  return (
    <View style={{ gap: 4 }}>
      {chosen ? (
        <View style={[styles.chosen, { borderColor: t.fieldLine, backgroundColor: t.field }]}>
          <Text numberOfLines={1} style={[t.type.body, { color: t.ink, flex: 1 }]}>
            {recordTitle(chosen)}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`Clear ${label}`} hitSlop={8} onPress={() => onChange(undefined)}>
            <Text style={{ color: t.mute, fontSize: 18 }}>×</Text>
          </Pressable>
        </View>
      ) : (
        <TextField
          accessibilityLabel={`Search ${label}`}
          placeholder={`Search ${label.toLowerCase()}`}
          value={query}
          onChangeText={setQuery}
        />
      )}
      {results.map((e) => (
        <Pressable
          key={e.localId}
          accessibilityRole="button"
          accessibilityLabel={`Choose ${recordTitle(e)}`}
          onPress={() => void choose(e).catch((err) => tellFailed('Link not saved', err))}
          style={({ pressed }) => [styles.result, rowPress(pressed)]}
        >
          <Text numberOfLines={1} style={[t.type.body, { color: t.ink }]}>
            {recordTitle(e)}
          </Text>
          <Text style={[t.type.small, { color: t.mute }]}>{e.folder}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chosen: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, minHeight: 44 },
  result: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 8, paddingHorizontal: 4 },
});
