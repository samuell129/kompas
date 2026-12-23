// Tags on a note (owner's pick A, 17 Dec, docs/mockups/note-tags.png): small grey tags under the title,
// ✕ removes one, + Tag opens a field that suggests tags already in use. Saved in the note's header.
import { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { NO_OUTLINE } from '../ui/controls';
import { Pressable } from '../ui/Pressable';
import { parseNote } from '../model/note';
import { fieldSize } from '../ui/touch';
import { tapSlop } from '../ui/tapSlop';
import { useTheme } from '../ui/useTheme';
import { useNotesService } from './NotesContext';
import type { IndexedNote } from './noteIndex';
import { cleanTag, suggestTags, tagCounts } from './noteTags';
import { saveOrTell } from '../ui/notice';

/** `readOnly` (a locked or read-only note): the tags show but can't be changed. */
export function TagRow({
  localId,
  content,
  index,
  readOnly = false,
}: {
  localId: string;
  content: string;
  index: IndexedNote[];
  readOnly?: boolean;
}) {
  const t = useTheme();
  const service = useNotesService();
  const tags = parseNote(content).tags;
  const [adding, setAdding] = useState(false);
  const [typed, setTyped] = useState('');
  const counts = useMemo(() => tagCounts(index.map((n) => n.tags)), [index]);
  const suggestions = adding && !readOnly ? suggestTags(counts, typed, tags) : [];

  const save = (next: string[]) => void saveOrTell('Tags not saved', () => service.setTags(localId, next), { key: `tags:${localId}` });
  const add = (tag: string) => {
    const clean = cleanTag(tag);
    if (clean && !tags.includes(clean)) save([...tags, clean]);
    setTyped('');
    setAdding(false);
  };

  if (readOnly && !tags.length) return null;
  const chip = { backgroundColor: t.dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)' };
  return (
    <View testID="tag-row" style={styles.wrap}>
      <View style={styles.row}>
        {tags.map((tag) => (
          <View key={tag} style={[styles.chip, chip]}>
            <Text numberOfLines={1} style={[styles.text, { color: t.ink }]}>
              {tag}
            </Text>
            {!readOnly && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove tag ${tag}`}
                hitSlop={6}
                onPress={() => save(tags.filter((x) => x !== tag))}
              >
                <Text style={[styles.x, { color: t.mute }]}>✕</Text>
              </Pressable>
            )}
          </View>
        ))}
        {readOnly ? null : adding ? (
          <TextInput
            accessibilityLabel="New tag"
            autoFocus
            autoCapitalize="none"
            value={typed}
            onChangeText={setTyped}
            onSubmitEditing={() => (typed.trim() ? add(typed) : setAdding(false))}
            onBlur={() => setTimeout(() => setAdding(false), 150)}
            onKeyPress={(e) => e.nativeEvent.key === 'Escape' && setAdding(false)}
            placeholder="tag"
            placeholderTextColor={t.mute}
            style={[styles.chip, styles.field, { color: t.ink, borderColor: t.link }]}
          />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add tag"
            hitSlop={tapSlop(26)}
            onPress={() => setAdding(true)}
            style={({ hovered }: { hovered?: boolean }) => [styles.chip, styles.add, { borderColor: t.link }, hovered && { opacity: 0.75 }]}
          >
            <Text style={[styles.text, { color: t.link }]}>+ Tag</Text>
          </Pressable>
        )}
      </View>
      {suggestions.length > 0 && (
        <View style={styles.row}>
          {suggestions.map((s) => (
            <Pressable
              key={s}
              accessibilityRole="button"
              accessibilityLabel={`Tag ${s}`}
              onPress={() => add(s)}
              style={({ hovered }: { hovered?: boolean }) => [styles.chip, chip, hovered && { opacity: 0.7 }]}
            >
              <Text style={[styles.text, { color: t.mute }]}>{s}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingTop: 10, gap: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 10, minHeight: 26, maxWidth: '100%' },
  text: { fontSize: 13, flexShrink: 1 },
  x: { fontSize: 11 },
  add: { borderWidth: 1, backgroundColor: 'transparent' },
  field: { ...NO_OUTLINE, borderWidth: 1.5, fontSize: fieldSize(13), minWidth: 110, paddingVertical: 2 },
});
