// A reflection (owner, 22 Dec, docs/mockups/reflection-page.png, B): one page to read and to write, in the
// notes' own editor. Around the text: its title, one line with the kind and key verse (press to change
// them), and Mark read and the text size beside Rich text | Markdown.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { IndexEntry } from '../data/fileIndex';
import { dayKey } from '../days/dates';
import { NoteEditor } from '../notes/NoteEditor';
import { useRecordWriter } from '../records/useRecordWriter';
import { Button, Chip, TextField } from '../ui/controls';
import { PAGE_MAX } from '../ui/pageWidth';
import { useTheme } from '../ui/useTheme';
import { KINDS, shortDate, toReflection } from './godModel';
import { READING_SIZES, stepReadingSize, useReadingSize } from './readingSize';

const LAST = READING_SIZES.length - 1;

export function ReflectionPage({ entry, onBack }: { entry: IndexEntry; onBack: () => void }) {
  const t = useTheme();
  const r = toReflection(entry);
  const writer = useRecordWriter(r.id);
  const size = useReadingSize();
  const [name, setName] = useState(typeof entry.fields.name === 'string' ? entry.fields.name : '');
  const [ref, setRef] = useState(r.ref ?? '');
  const [open, setOpen] = useState(false);
  const [sizing, setSizing] = useState(false);
  const about = [KINDS.find((k) => k.value === r.kind)!.label, ref.trim()].filter(Boolean).join(', ');

  const tools = (
    <View style={styles.row}>
      <Chip label="Aa" accessibilityLabel="Text size" selected={sizing} onPress={() => setSizing((x) => !x)} />
      <Chip
        label={r.readOn ? `Read ${shortDate(r.readOn)}` : 'Mark read'}
        accessibilityLabel={r.readOn ? `Read ${shortDate(r.readOn)}` : 'Mark read'}
        selected={!!r.readOn}
        onPress={() => void writer.change((x) => ({ ...x, readOn: x.readOn ? undefined : dayKey(new Date()) }))}
      />
    </View>
  );

  const head = ({ viewOnly, onDelete }: { viewOnly: boolean; onDelete: () => void }) => (
    <View style={styles.head}>
      {sizing && (
        <View style={styles.row}>
          <Button
            variant="secondary"
            label="A−"
            accessibilityLabel="Smaller text"
            disabled={size === READING_SIZES[0]}
            onPress={() => stepReadingSize(-1)}
          />
          <Text style={[t.type.small, { color: t.mute }]}>{`${size} px`}</Text>
          <Button
            variant="secondary"
            label="A+"
            accessibilityLabel="Larger text"
            disabled={size === READING_SIZES[LAST]}
            onPress={() => stepReadingSize(1)}
          />
        </View>
      )}
      <TextInput
        accessibilityLabel="Title"
        placeholder="Title"
        placeholderTextColor={t.mute}
        editable={!viewOnly}
        value={name}
        onChangeText={(v) => {
          setName(v);
          if (v.trim()) writer.type('name', v.trim());
        }}
        style={[styles.title, { color: t.ink }]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={about}
        accessibilityState={{ expanded: open, disabled: viewOnly }}
        disabled={viewOnly}
        onPress={() => setOpen((x) => !x)}
        style={({ pressed }) => [styles.about, pressed && { opacity: 0.6 }]}
      >
        <Text style={[styles.aboutText, { color: t.mute }]}>{viewOnly ? about : `${about} ${open ? '▴' : '▾'}`}</Text>
      </Pressable>
      {open && !viewOnly && (
        <View style={styles.details}>
          <View style={styles.row}>
            {KINDS.map((k) => (
              <Chip
                key={k.value}
                label={k.label}
                accessibilityLabel={k.label}
                selected={r.kind === k.value}
                onPress={() => void writer.change((x) => ({ ...x, kind: k.value }))}
              />
            ))}
          </View>
          <TextField
            accessibilityLabel="Key verse"
            placeholder="Key verse, e.g. Mark 9:35"
            value={ref}
            onChangeText={(v) => {
              setRef(v);
              writer.type('ref', v.trim());
            }}
          />
          <View style={styles.row}>
            <Button variant="danger" label="Delete reflection" onPress={onDelete} />
          </View>
        </View>
      )}
    </View>
  );

  return (
    <View testID="note-page" style={styles.page}>
      <NoteEditor localId={entry.localId} onDeleted={onBack} page={{ what: 'reflection', head, tools, textSize: size }} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  head: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4 },
  title: { fontSize: 26, fontWeight: '700', padding: 0, minHeight: 36 },
  about: { minHeight: 32, justifyContent: 'center', alignSelf: 'flex-start' },
  aboutText: { fontSize: 15, fontWeight: '600' },
  details: { gap: 10, paddingVertical: 8 },
});
