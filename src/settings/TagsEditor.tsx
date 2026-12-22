// Settings › Tags (owner's pick A, 17 Dec, docs/mockups/note-tags.png): every tag on notes with how many
// notes have it. Rename one (every note follows; renaming to a tag in use merges them) or delete it.
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { NO_OUTLINE } from '../ui/controls';
import { Pressable } from '../ui/Pressable';
import { useNotesService } from '../notes/NotesContext';
import { useNoteIndex } from '../notes/noteIndex';
import { cleanTag, tagCounts } from '../notes/noteTags';
import { confirmAction } from '../ui/confirm';
import { GlassCard } from '../ui/glass';
import { fieldSize } from '../ui/touch';
import { useTheme } from '../ui/useTheme';
import { saveOrTell } from '../ui/notice';
import { SECTION_HEADING } from '../ui/heading';

const notes = (n: number) => `${n} ${n === 1 ? 'note' : 'notes'}`;

export function TagsEditor() {
  const t = useTheme();
  const service = useNotesService();
  const index = useNoteIndex();
  const tags = tagCounts(index.map((n) => n.tags));
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');

  const rename = (from: string) => {
    const to = cleanTag(name);
    setEditing(null);
    if (to && to !== from) void saveOrTell('Tag not renamed', () => service.renameTag(from, to));
  };
  const remove = (tag: string, n: number) =>
    confirmAction(`Delete the tag "${tag}"?`, `It comes off ${notes(n)}. The notes stay.`, 'Delete', () => {
      void saveOrTell('Tag not deleted', () => service.removeTag(tag));
    });

  const link = (label: string, a11y: string, onPress: () => void, danger = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} hitSlop={6} onPress={onPress}>
      <Text style={[t.type.small, { color: danger ? t.danger : t.link }]}>{label}</Text>
    </Pressable>
  );

  return (
    <GlassCard style={styles.card}>
      <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
        Tags
      </Text>
      <Text style={[t.type.small, { color: t.mute }]}>Tags on your notes. Renaming one to a tag you already use puts them together.</Text>
      {!tags.length && <Text style={{ color: t.mute }}>No tags yet. Add them under a note’s title with + Tag.</Text>}
      {tags.map(({ tag, n }) => (
        <View key={tag} style={[styles.row, { borderBottomColor: t.line }]}>
          {editing === tag ? (
            <TextInput
              accessibilityLabel={`New name for ${tag}`}
              autoFocus
              autoCapitalize="none"
              value={name}
              onChangeText={setName}
              onSubmitEditing={() => rename(tag)}
              onBlur={() => setEditing(null)}
              style={[styles.field, { color: t.ink, borderColor: t.link }]}
            />
          ) : (
            <Text accessibilityLabel={`${tag}, ${notes(n)}`} style={[styles.tag, { color: t.ink }]}>
              #{tag}
            </Text>
          )}
          <Text style={[t.type.small, { color: t.mute }]}>{notes(n)}</Text>
          {editing !== tag &&
            link('Rename', `Rename ${tag}`, () => {
              setName(tag);
              setEditing(tag);
            })}
          {editing !== tag && link('Delete', `Delete tag ${tag}`, () => remove(tag, n), true)}
        </View>
      ))}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  tag: { flex: 1, fontSize: 15 },
  field: { ...NO_OUTLINE, flex: 1, fontSize: fieldSize(15), borderWidth: 1.5, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
});
