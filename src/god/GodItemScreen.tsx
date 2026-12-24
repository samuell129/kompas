// One God record (spec 8.14): a saved verse, a study, a reflection, a song, a setlist, a Školka lesson
// or a KD event. Each kind lists its fields; choices save at once, typed text after a short pause, and
// the body (notes, the reflection's text, the lyrics) is plain Markdown. Some kinds add a part of
// their own (a song's lyrics and Stage view, a setlist's songs, a lesson's plan, a KD's teams).
import type { Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { IndexEntry } from '../data/fileIndex';
import { useRecordWriter } from '../records/useRecordWriter';
import { useRecordById, useRecords } from '../records/useRecords';
import { removeWithUndo } from '../records/removeWithUndo';
import { Chip, TextField } from '../ui/controls';
import { DetailRows } from '../ui/DetailRows';
import { LinksIn } from '../ui/LinksIn';
import { PlainArea } from '../ui/PlainArea';
import { SectionTitle } from '../ui/SectionTitle';
import { TitleField } from '../ui/TitleField';
import { useTopActions } from '../ui/TopActions';
import { GlassCard } from '../ui/glass';
import { MissingRecord } from '../ui/MissingRecord';
import { useTheme } from '../ui/useTheme';
import { useTyped, useTypedFields } from '../ui/useTyped';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { EXTRAS } from './godExtras';
import { GOD_FOLDERS, KINDS, LANGS, lyricParts } from './godModel';
import { GodTextPage } from './GodTextPage';
import { PageScroll } from '../ui/PageScroll';
import './sborParts';
import './worshipParts';
import { usePaper } from '../ui/paper';

export type FieldSpec = {
  key: string;
  label: string;
  kind?: 'text' | 'choice' | 'date' | 'list';
  options?: readonly { value: string; label: string }[];
  placeholder?: string;
};
export type Schema = { what: string; nameLabel: string; fields: FieldSpec[]; bodyLabel: string; bodyHint?: string };

const date = (key: string, label: string): FieldSpec => ({ key, label, kind: 'date', placeholder: 'YYYY-MM-DD' });

/** The Czech value stays in the song's file. */
export const PACES = [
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
      { key: 'author', label: 'Author' },
      { key: 'style', label: 'Style' },
      { key: 'key', label: 'Key', placeholder: 'G' },
      { key: 'tempo', label: 'Tempo', placeholder: '72' },
      { key: 'time', label: 'Time signature', placeholder: '4/4' },
      { key: 'lang', label: 'Language', kind: 'choice', options: LANGS.map((l) => ({ value: l, label: l })) },
      { key: 'pace', label: 'Pace', kind: 'choice', options: PACES },
      { key: 'order', label: 'Order', placeholder: 'V1, REF, V2, REF' },
      { key: 'verse', label: 'Verse', placeholder: 'Psalm 23' },
      { key: 'themes', label: 'Themes', kind: 'list', placeholder: 'love, grace' },
      { key: 'use', label: 'Use', placeholder: 'opening, response…' },
      { key: 'youtube', label: 'YouTube link' },
      { key: 'pdf', label: 'PDF link' },
      { key: 'pptx', label: 'PPTX link' },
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

/** Kinds that are mostly text open in the notes' editor instead of a form. */
const TEXT_PAGES: string[] = [GOD_FOLDERS.reflections, GOD_FOLDERS.verses, GOD_FOLDERS.studies, GOD_FOLDERS.setlists];

type Nav = { onBack: () => void; onOpen: (href: Href) => void };

export function GodItemScreen({ id, ...nav }: { id: string } & Nav) {
  const entry = useRecordById(id);
  const schema = entry && SCHEMAS[entry.folder];
  if (!entry || !schema) return <MissingRecord what="page" onBack={nav.onBack} />;
  if (TEXT_PAGES.includes(entry.folder)) return <GodTextPage key={id} entry={entry} schema={schema} {...nav} />;
  return <ItemForm key={id} entry={entry} schema={schema} {...nav} />;
}

const asText = (v: unknown): string => (Array.isArray(v) ? v.join(', ') : typeof v === 'string' || typeof v === 'number' ? String(v) : '');

const toList = (v: string) =>
  v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

/** A choice as a pill's words, a list joined; '' when there is nothing. */
const shownValue = (f: FieldSpec, v: string) => (f.kind === 'choice' ? (f.options!.find((o) => o.value === v)?.label ?? v) : v);

function ItemForm({ entry, schema, onBack, onOpen }: { entry: IndexEntry; schema: Schema } & Nav) {
  const t = useTheme();
  const id = String(entry.fields.id);
  const writer = useRecordWriter(id);
  const records = useRecords();
  const boxes = useTypedFields((key) => asText(entry.fields[key]));
  const [body, setBody, bodyGuard, bodyBase] = useTyped(entry.body);
  const Extra = EXTRAS[entry.folder];
  const song = entry.folder === GOD_FOLDERS.songs;
  const sings = song && lyricParts(entry.body).some((p) => p.lines.length > 0);
  // A song is read and played from; its text is changed after Edit. One without lyrics starts there.
  const [editing, setEditing] = useState(!sings);
  const [stage, setStage] = useState(false);
  const name = asText(entry.fields.name);
  const favourite = entry.fields.favourite === true;

  const typed = (f: FieldSpec, v: string) => {
    const base = boxes.base(f.key);
    boxes.type(f.key, v);
    if (f.kind === 'list') writer.type(f.key, toList(v), toList(base), (x) => toList(asText(x)));
    else writer.type(f.key, v.trim(), base, asText);
  };

  // What was typed is saved first, so Undo brings back all of it.
  const remove = async () => {
    await writer.flush();
    if (await removeWithUndo(schema.what, () => records.remove(id), records.restore)) onBack();
  };

  const words = useTopActions(schema.what[0].toUpperCase() + schema.what.slice(1), [
    ...(sings ? [{ label: 'Stage view', icon: ['play_arrow', 'play'] as [string, string], onPress: () => setStage(true), top: true }] : []),
    ...(song
      ? [
          {
            label: editing ? 'Done' : 'Edit',
            icon: (editing ? ['check', 'checkmark'] : ['edit', 'pencil']) as [string, string],
            onPress: () => setEditing(!editing),
            top: true,
          },
          {
            label: 'Favourite',
            icon: ['star', 'star'] as [string, string],
            checked: favourite,
            onPress: () => void writer.change((x) => ({ ...x, favourite: x.favourite === true ? undefined : true })),
          },
        ]
      : []),
    { label: `Delete ${schema.what}`, icon: ['delete', 'trash'], danger: true, onPress: () => void remove() },
  ]);

  const rows = schema.fields.map((f) => {
    const v = f.kind === 'choice' ? asText(entry.fields[f.key]) : boxes.shown(f.key);
    return {
      key: f.key,
      label: f.label,
      value: shownValue(f, v) || 'None',
      empty: !v,
      editor:
        f.kind === 'choice' ? (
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
        ) : (
          <TextField
            accessibilityLabel={f.label}
            placeholder={f.placeholder}
            value={v}
            onChangeText={(x) => typed(f, x)}
            {...boxes.guard(f.key)}
          />
        ),
    };
  });
  const val = (k: string) => boxes.shown(k).trim();
  const line = song
    ? [favourite && '★', val('key') && `Key ${val('key')}`, val('tempo') && `${val('tempo')} bpm`, val('time')].filter(Boolean).join(', ')
    : '';
  const details = (
    <>
      <SectionTitle title="Details" />
      <DetailRows rows={rows} testID="details" />
      {song && <LinksIn text={['youtube', 'pdf', 'pptx'].map(val).join(' ')} />}
    </>
  );

  const paper = usePaper('content');
  return (
    <PageScroll
      {...paper}
      title={name}
      plain={song}
      contentContainerStyle={[styles.content, { gap: t.space.md }]}
      keyboardShouldPersistTaps="handled"
    >
      {words}
      <View>
        <TitleField name={name} label={schema.nameLabel} onType={(v, base) => writer.type('name', v, base, asText)} />
        {!!line && <Text style={[styles.line, { color: t.onWall2 }]}>{line}</Text>}
      </View>
      {!song && details}
      {Extra && !(song && editing) && <Extra entry={entry} onOpen={onOpen} stage={{ open: stage, onClose: () => setStage(false) }} />}
      {editing && (
        <>
          <SectionTitle title={schema.bodyLabel} />
          <GlassCard style={{ gap: 6 }}>
            {!!schema.bodyHint && <Text style={[styles.line, { color: t.mute }]}>{schema.bodyHint}</Text>}
            <PlainArea
              label={schema.bodyLabel}
              placeholder="Write here"
              value={body}
              onChangeText={(v) => {
                setBody(v);
                writer.typeBody(v, bodyBase);
              }}
              guard={bodyGuard}
              minHeight={160}
            />
          </GlassCard>
        </>
      )}
      {song && details}
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  line: { fontSize: 14, lineHeight: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
