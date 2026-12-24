// A reflection, a saved verse, a study passage or a setlist (with its songs above the text) (owner, 22 Dec, docs/mockups/reflection-page.png, B): one
// page to read and to write, in the notes' own editor. Around the text: its title, one line with its
// details (press to change them), and the text size and Mark read (reflections) beside Rich text | Markdown.
import { useState } from 'react';
import type { Href } from 'expo-router';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { usePane, useWindowSize } from '../ui/useWindowSize';
import { Pressable } from '../ui/Pressable';
import type { IndexEntry } from '../data/fileIndex';
import { dayKey } from '../days/dates';
import { NoteEditor } from '../notes/NoteEditor';
import { useRecordWriter } from '../records/useRecordWriter';
import { Button, Chip, NO_OUTLINE, TextField } from '../ui/controls';
import { PAGE_MAX } from '../ui/pageWidth';
import { useTheme } from '../ui/useTheme';
import { useTypedFields } from '../ui/useTyped';
import type { FieldSpec, Schema } from './GodItemScreen';
import { EXTRAS } from './godExtras';
import { GOD_FOLDERS, shortDate } from './godModel';
import { READING_SIZES, stepReadingSize, useReadingSize } from './readingSize';
import { shrink } from '../ui/press';

const LAST = READING_SIZES.length - 1;

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

export function GodTextPage({
  entry,
  schema,
  onBack,
  onOpen,
}: {
  entry: IndexEntry;
  schema: Schema;
  onBack: () => void;
  onOpen: (href: Href) => void;
}) {
  const Extra = EXTRAS[entry.folder];
  const { height } = useWindowSize();
  const pane = usePane();
  const t = useTheme();
  const { fields } = entry;
  const writer = useRecordWriter(String(fields.id));
  const size = useReadingSize();
  const boxes = useTypedFields((key) => text(fields[key]));
  const name = boxes.shown('name');
  const [open, setOpen] = useState(false);
  const [sizing, setSizing] = useState(false);
  const reflection = entry.folder === GOD_FOLDERS.reflections;
  const readOn = text(fields.readOn);
  // An unset kind counts as the first one, as in the list of reflections.
  const chosen = (f: FieldSpec) => f.options!.find((o) => o.value === fields[f.key]) ?? f.options![0];

  const shown = schema.fields
    .map((f) => {
      const v = boxes.shown(f.key).trim();
      if (f.kind === 'choice') return chosen(f).label;
      if (f.kind === 'date') return shortDate(v) || v;
      return v === name.trim() ? '' : v; // a saved verse is titled with its reference
    })
    .filter(Boolean);
  const about = shown.join(', ') || `Add ${schema.fields.map((f) => f.label.toLowerCase()).join(', ')}`;

  const tools = (
    <View style={styles.row}>
      <Chip label="Aa" accessibilityLabel="Text size" selected={sizing} onPress={() => setSizing((x) => !x)} />
      {reflection && (
        <Chip
          label={readOn ? `Read ${shortDate(readOn)}` : 'Mark read'}
          accessibilityLabel={readOn ? `Read ${shortDate(readOn)}` : 'Mark read'}
          selected={!!readOn}
          onPress={() => void writer.change((x) => ({ ...x, readOn: x.readOn ? undefined : dayKey(new Date()) }))}
        />
      )}
    </View>
  );

  const details = (viewOnly: boolean, onDelete: () => void) =>
    open &&
    !viewOnly && (
      <View style={styles.details}>
        {schema.fields.map((f) =>
          f.kind === 'choice' ? (
            <View key={f.key} style={styles.row}>
              {f.options!.map((o) => (
                <Chip
                  key={o.value}
                  label={o.label}
                  accessibilityLabel={o.label}
                  selected={chosen(f).value === o.value}
                  onPress={() => void writer.change((x) => ({ ...x, [f.key]: o.value }))}
                />
              ))}
            </View>
          ) : (
            <View key={f.key} style={{ gap: 4 }}>
              <Text style={[t.type.small, { color: t.mute }]}>{f.label}</Text>
              <TextField
                accessibilityLabel={f.label}
                placeholder={f.placeholder}
                value={boxes.shown(f.key)}
                onChangeText={(v) => {
                  const base = boxes.base(f.key);
                  boxes.type(f.key, v);
                  writer.type(f.key, v.trim(), base);
                }}
                {...boxes.guard(f.key)}
              />
            </View>
          ),
        )}
        <View style={styles.row}>
          <Button variant="danger" label={`Delete ${schema.what}`} onPress={onDelete} />
        </View>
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
      {/* The title wraps like a note's: an unseen copy of it gives the field its height. */}
      <View>
        <Text
          testID="title-size"
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.title, { opacity: 0 }]}
        >
          {name || schema.nameLabel}
        </Text>
        <TextInput
          multiline
          submitBehavior="blurAndSubmit"
          accessibilityLabel={schema.nameLabel}
          placeholder={schema.nameLabel}
          placeholderTextColor={t.mute}
          editable={!viewOnly}
          value={name}
          onChangeText={(v) => {
            const line = v.replace(/\s*\n\s*/g, ' ').trimStart();
            const base = boxes.base('name');
            boxes.type('name', line);
            if (line.trim()) writer.type('name', line.trim(), base);
          }}
          {...boxes.guard('name')}
          style={[styles.title, StyleSheet.absoluteFill, { color: t.ink }, NO_OUTLINE]}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={about}
        accessibilityState={{ expanded: open, disabled: viewOnly }}
        disabled={viewOnly}
        onPress={() => setOpen((x) => !x)}
        style={({ pressed }) => [styles.about, shrink(pressed)]}
      >
        <Text style={[styles.aboutText, { color: t.mute }]}>{viewOnly ? about : `${about} ${open ? '▴' : '▾'}`}</Text>
      </Pressable>
      {Extra ? (
        <>
          {/* A long list of songs scrolls by itself, so the text below always keeps its room. */}
          <ScrollView style={{ maxHeight: Math.round(height * 0.42) }} keyboardShouldPersistTaps="handled">
            {details(viewOnly, onDelete)}
            <Extra entry={entry} onOpen={onOpen} viewOnly={viewOnly} />
          </ScrollView>
          <Text style={[t.type.small, { color: t.mute, paddingTop: 10 }]}>{schema.bodyLabel}</Text>
        </>
      ) : (
        details(viewOnly, onDelete)
      )}
    </View>
  );

  return (
    <View testID="note-page" style={[styles.page, !!pane && styles.pane]}>
      <NoteEditor localId={entry.localId} onDeleted={onBack} page={{ what: schema.what, head, tools, textSize: size }} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  // As a note beside its list (NotesPage).
  pane: { paddingTop: 44, paddingHorizontal: 32, maxWidth: 'var(--kompas-column, 824px)' as never },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  head: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4 },
  title: { fontSize: 26, lineHeight: 34, fontWeight: '700', padding: 0, minHeight: 36, overflow: 'hidden' },
  about: { minHeight: 32, justifyContent: 'center', alignSelf: 'flex-start' },
  aboutText: { fontSize: 15, fontWeight: '600' },
  details: { gap: 10, paddingVertical: 8 },
});
