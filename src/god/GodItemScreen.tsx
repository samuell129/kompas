// One God record (spec 8.14): a saved verse, a study, a reflection, a song, a setlist, a Školka lesson
// or a KD event. Each kind lists its fields; choices save at once, typed text after a short pause, and
// the body (notes, the reflection's text, the lyrics) is plain Markdown. Some kinds add a part of
// their own below the fields (a song's Stage view, a setlist's songs, a lesson's plan, a KD's teams).
import type { Href } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { IndexEntry } from '../data/fileIndex';
import { useRecordWriter } from '../records/useRecordWriter';
import { useRecordById, useRecords } from '../records/useRecords';
import { confirmDelete } from '../ui/confirm';
import { Button, Chip, TextField } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { SIDEBAR_MIN_WIDTH } from '../ui/GlassTabBar';
import { MissingRecord } from '../ui/MissingRecord';
import { useTheme } from '../ui/useTheme';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { EXTRAS } from './godExtras';
import { GOD_FOLDERS, KINDS, LANGS } from './godModel';
import { ReadingBar, ReflectionReader } from './ReflectionReader';
import './sborParts';
import './worshipParts';

export type FieldSpec = {
  key: string;
  label: string;
  kind?: 'text' | 'choice' | 'date' | 'list';
  options?: readonly { value: string; label: string }[];
  placeholder?: string;
  /** In a compact row: the narrowest the field gets before it wraps, and its share of the spare width. */
  min?: number;
  grow?: number;
};
/** `rows`: field keys that share a line (a song has too many fields for one line each); without it each
 *  field takes its own line. Rows wrap on a phone. */
export type Schema = { rows?: string[][]; what: string; nameLabel: string; fields: FieldSpec[]; bodyLabel: string; bodyHint?: string };

const date = (key: string, label: string): FieldSpec => ({ key, label, kind: 'date', placeholder: 'YYYY-MM-DD' });

/** The Czech value stays in the song's file. */
const PACES = [
  { value: 'pomalá', label: 'slow' },
  { value: 'střední', label: 'medium' },
  { value: 'rychlá', label: 'fast' },
];

export const SCHEMAS: Record<string, Schema> = {
  [GOD_FOLDERS.verses]: {
    what: 'saved verse',
    nameLabel: 'Name',
    fields: [{ key: 'ref', label: 'Reference' }, date('date', 'Date'), { key: 'theme', label: 'Theme' }],
    bodyLabel: 'Text and notes',
  },
  [GOD_FOLDERS.studies]: {
    what: 'study passage',
    nameLabel: 'Theme',
    fields: [{ key: 'ref', label: 'Reference', placeholder: 'Jeremiah 29:10-14' }],
    bodyLabel: 'Notes',
  },
  [GOD_FOLDERS.reflections]: {
    what: 'reflection',
    nameLabel: 'Title',
    fields: [
      { key: 'kind', label: 'Kind', kind: 'choice', options: KINDS },
      { key: 'ref', label: 'Key verse', placeholder: 'Mark 9:35' },
    ],
    bodyLabel: 'Text',
  },
  [GOD_FOLDERS.songs]: {
    what: 'song',
    nameLabel: 'Title',
    fields: [
      { key: 'author', label: 'Author', min: 140, grow: 3 },
      { key: 'style', label: 'Style', min: 140, grow: 2 },
      { key: 'key', label: 'Key', placeholder: 'G', min: 76 },
      { key: 'tempo', label: 'Tempo', placeholder: '72', min: 76 },
      { key: 'time', label: 'Time signature', placeholder: '4/4', min: 100 },
      { key: 'lang', label: 'Language', kind: 'choice', options: LANGS.map((l) => ({ value: l, label: l })) },
      { key: 'pace', label: 'Pace', kind: 'choice', options: PACES },
      { key: 'order', label: 'Order', placeholder: 'V1, REF, V2, REF', min: 180, grow: 3 },
      { key: 'verse', label: 'Verse', placeholder: 'Psalm 23', min: 100, grow: 1 },
      { key: 'themes', label: 'Themes', kind: 'list', placeholder: 'love, grace', min: 140, grow: 2 },
      { key: 'use', label: 'Use', placeholder: 'opening, response…', min: 140, grow: 2 },
      { key: 'youtube', label: 'YouTube link', min: 140 },
      { key: 'pdf', label: 'PDF link', min: 140 },
      { key: 'pptx', label: 'PPTX link', min: 140 },
    ],
    rows: [
      ['author', 'style'],
      ['key', 'tempo', 'time', 'lang', 'pace'],
      ['order', 'verse', 'themes', 'use'],
      ['youtube', 'pdf', 'pptx'],
    ],
    bodyLabel: 'Lyrics and chords',
    bodyHint: 'Start each part with a line like "## V1" or "## REF"; put chords in brackets: [G]God is [D]love',
  },
  [GOD_FOLDERS.setlists]: {
    what: 'setlist',
    nameLabel: 'Name',
    fields: [date('date', 'Date'), { key: 'place', label: 'Place' }, { key: 'band', label: 'Band' }],
    bodyLabel: 'Notes and words between songs',
  },
  [GOD_FOLDERS.lessons]: {
    what: 'lesson',
    nameLabel: 'Title',
    fields: [
      date('date', 'Date'),
      { key: 'goal', label: 'Goal' },
      { key: 'age', label: 'Age', placeholder: '6–10' },
      { key: 'verse', label: 'Verse' },
      { key: 'idea', label: 'Main idea' },
      { key: 'materials', label: 'Materials' },
    ],
    bodyLabel: 'Lesson text',
  },
  [GOD_FOLDERS.kd]: {
    what: 'KD event',
    nameLabel: 'Name',
    fields: [date('start', 'First day'), date('end', 'Last day'), { key: 'theme', label: 'Theme' }],
    bodyLabel: 'Program by day',
    bodyHint: 'One "## Day 1" heading per day, then the program',
  },
};

type Nav = { onBack: () => void; onOpen: (href: Href) => void };

export function GodItemScreen({ id, ...nav }: { id: string } & Nav) {
  const entry = useRecordById(id);
  const schema = entry && SCHEMAS[entry.folder];
  if (!entry || !schema) return <MissingRecord what="page" onBack={nav.onBack} />;
  if (entry.folder === GOD_FOLDERS.reflections) return <ReflectionPage key={id} entry={entry} schema={schema} {...nav} />;
  return <ItemForm key={id} entry={entry} schema={schema} {...nav} />;
}

/** Opens for reading; an empty one opens in the form. The form is made anew each time, from the newest text. */
function ReflectionPage({ entry, ...rest }: { entry: IndexEntry; schema: Schema } & Nav) {
  const [editing, setEditing] = useState(!entry.body.trim());
  return editing ? (
    <ItemForm entry={entry} {...rest} onDone={() => setEditing(false)} />
  ) : (
    <ReflectionReader entry={entry} onEdit={() => setEditing(true)} />
  );
}

const asText = (v: unknown): string => (Array.isArray(v) ? v.join(', ') : typeof v === 'string' || typeof v === 'number' ? String(v) : '');

function ItemForm({ entry, schema, onBack, onOpen, onDone }: { entry: IndexEntry; schema: Schema; onDone?: () => void } & Nav) {
  const t = useTheme();
  // On a phone the star stands alone, so the title keeps its room.
  const wide = useWindowDimensions().width >= SIDEBAR_MIN_WIDTH;
  const id = String(entry.fields.id);
  const writer = useRecordWriter(id);
  const records = useRecords();
  const [text, setText] = useState<Record<string, string>>(() =>
    Object.fromEntries([['name', asText(entry.fields.name)], ...schema.fields.map((f) => [f.key, asText(entry.fields[f.key])])]),
  );
  const [body, setBody] = useState(entry.body);
  const [bodyHeight, setBodyHeight] = useState(0);
  const Extra = EXTRAS[entry.folder];

  const typed = (f: FieldSpec | { key: string; kind?: undefined }, v: string) => {
    setText((x) => ({ ...x, [f.key]: v }));
    if (f.kind === 'list') {
      const list = v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      void writer.change((x) => ({ ...x, [f.key]: list.length ? list : undefined }));
    } else if (f.key !== 'name' || v.trim()) writer.type(f.key, v.trim());
  };

  const remove = () =>
    confirmDelete(`Delete this ${schema.what}? This can't be undone.`, () => {
      void records.remove(id).then(onBack);
    });

  const field = (f: FieldSpec, inRow = false) =>
    f.kind === 'choice' ? (
      <View key={f.key} style={{ gap: 6 }}>
        <Text style={[t.type.small, { color: t.mute }]}>{f.label}</Text>
        <View style={styles.chips}>
          {f.options!.map((o) => (
            <Chip
              key={o.value}
              label={o.label}
              accessibilityLabel={o.label}
              selected={entry.fields[f.key] === o.value}
              onPress={() => void writer.change((x) => ({ ...x, [f.key]: x[f.key] === o.value ? undefined : o.value }))}
            />
          ))}
        </View>
      </View>
    ) : (
      <View key={f.key} style={[{ gap: 4 }, inRow && { flexGrow: f.grow ?? 1, flexBasis: f.min, minWidth: f.min }]}>
        <Text style={[t.type.small, { color: t.mute }]}>{f.label}</Text>
        <TextField accessibilityLabel={f.label} placeholder={f.placeholder} value={text[f.key]} onChangeText={(v) => typed(f, v)} />
      </View>
    );

  const form = (
    <ScrollView contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <GlassCard style={{ gap: t.space.md }}>
        <View testID="name-row" style={styles.nameRow}>
          <TextField
            accessibilityLabel={schema.nameLabel}
            placeholder={schema.nameLabel}
            value={text.name}
            onChangeText={(v) => typed({ key: 'name' }, v)}
            style={styles.name}
            containerStyle={styles.nameField}
          />
          {entry.folder === GOD_FOLDERS.songs && (
            <Chip
              label={`${entry.fields.favourite === true ? '★' : '☆'}${wide ? ' Favourite' : ''}`}
              accessibilityLabel="Favourite"
              selected={entry.fields.favourite === true}
              onPress={() => void writer.change((x) => ({ ...x, favourite: x.favourite === true ? undefined : true }))}
            />
          )}
        </View>
        {schema.rows
          ? schema.rows.map((keys, n) => (
              <View key={n} testID={`fields-row-${n}`} style={styles.fieldRow}>
                {keys.map((k) =>
                  field(
                    schema.fields.find((f) => f.key === k)!,
                    true,
                  ),
                )}
              </View>
            ))
          : schema.fields.map((f) => field(f))}
      </GlassCard>

      {Extra && <Extra entry={entry} onOpen={onOpen} />}

      <GlassCard style={{ gap: 6 }}>
        <Text style={[t.type.small, { color: t.mute }]}>{schema.bodyLabel}</Text>
        {!!schema.bodyHint && <Text style={[t.type.small, { color: t.mute }]}>{schema.bodyHint}</Text>}
        <TextField
          accessibilityLabel={schema.bodyLabel}
          multiline
          value={body}
          onChangeText={(v) => {
            setBody(v);
            writer.typeBody(v);
          }}
          // The box grows with its text, so the page scrolls and not the box.
          onContentSizeChange={(e) => setBodyHeight(e.nativeEvent.contentSize.height + 2)}
          style={[styles.body, { minHeight: Math.max(240, bodyHeight) }]}
        />
      </GlassCard>

      <View style={styles.chips}>
        <Button label={`Delete ${schema.what}`} variant="danger" onPress={remove} />
      </View>
    </ScrollView>
  );
  if (!onDone) return form;
  return (
    <View style={styles.flex}>
      {form}
      <ReadingBar>
        <View style={styles.flex}>
          <Button label="Done" onPress={() => void writer.flush().then(onDone)} />
        </View>
      </ReadingBar>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  name: { fontSize: 24, fontWeight: '700' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nameField: { flex: 1, minWidth: 0 },
  fieldRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  body: { textAlignVertical: 'top', fontSize: 16, lineHeight: 24 },
});
