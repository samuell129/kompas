// One collection item (a book, recipe, tip, film/series/album, place, tool or Interesting note; Apple redesign, 24 Dec 2026):
// the cover beside the name, what is known about it as lines, then the sections its layout lists. A recipe is read first and
// changed after Edit. Choices save at once; typed text saves after a short pause and when the page closes.
import * as Clipboard from 'expo-clipboard';
import type { Href } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useWindowSize } from '../ui/useWindowSize';
import { Pressable } from '../ui/Pressable';
import type { IndexEntry } from '../data/fileIndex';
import { dayKey } from '../days/dates';
import { withValue } from '../records/records';
import { useRecordById, useRecords } from '../records/useRecords';
import { useRecordWriter } from '../records/useRecordWriter';
import { removeWithUndo } from '../records/removeWithUndo';
import { Button, Chip, Segmented, TextField } from '../ui/controls';
import { DetailRows, type Detail } from '../ui/DetailRows';
import { PlainArea } from '../ui/PlainArea';
import { Lines, ROWS_PAD } from '../ui/Rows';
import { SectionTitle, TextButton } from '../ui/SectionTitle';
import { TitleField } from '../ui/TitleField';
import { useTopActions } from '../ui/TopActions';
import { GlassCard } from '../ui/glass';
import { LinksIn } from '../ui/LinksIn';
import { MissingRecord } from '../ui/MissingRecord';
import { useTheme } from '../ui/useTheme';
import { useTyped, useTypedFields } from '../ui/useTyped';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { capital, coverUrl, practiceOf, ratingOf, str, strs, valueLabel, type Chapter, type PracticeItem } from './collectionsModel';
import { Cover, NoPhoto, Stars } from './collectionsUi';
import { useFoodCategories } from './FoodCategories';
import { LAYOUTS, type Control, type Layout, type Section } from './itemLayouts';
import { ToBuyPicker } from './ToBuyPicker';
import { PageScroll } from '../ui/PageScroll';
import { usePaper } from '../ui/paper';

type Nav = { onBack: () => void; onOpen?: (href: Href) => void };

export function ItemScreen({ id, onBack }: { id: string } & Nav) {
  const entry = useRecordById(id);
  const layout = entry && LAYOUTS[entry.folder];
  if (!entry || !layout) return <MissingRecord what="item" onBack={onBack} />;
  return <ItemForm key={id} entry={entry} layout={layout} onBack={onBack} />;
}

const textOf = (v: unknown): string => (Array.isArray(v) ? v.join(', ') : (str(v) ?? ''));
const chaptersOf = (v: unknown): Chapter[] =>
  (Array.isArray(v) ? (v as Chapter[]) : [])
    .filter((c) => c && typeof c === 'object')
    .map((c) => ({ name: str(c.name), summary: str(c.summary), notes: str(c.notes) }));
const toLines = (s: string) =>
  s
    .split('\n')
    .map((l) => l.replace(/^\s*\d+[.)]\s*/, '').trim())
    .filter(Boolean);

function ItemForm({ entry, layout, onBack }: { entry: IndexEntry; layout: Layout } & Nav) {
  const t = useTheme();
  const foodCats = useFoodCategories();
  const { width } = useWindowSize();
  const wide = width >= 600;
  const id = String(entry.fields.id ?? entry.localId);
  const f = entry.fields;
  const records = useRecords();
  const save = useRecordWriter(id);
  const today = dayKey(new Date());
  // The boxes of text and of lists; a numbered list shows its numbers, the file keeps only the lines.
  const lines = new Map(layout.sections.flatMap((s) => (s.kind === 'lines' ? [[s.key, !!s.numbered] as const] : [])));
  const boxes = useTypedFields((key) =>
    lines.has(key)
      ? strs(f[key])
          .map((l, n) => (lines.get(key) ? `${n + 1}. ${l}` : l))
          .join('\n')
      : textOf(f[key]),
  );
  const [bodyText, setBodyText, bodyGuard, bodyBase] = useTyped(entry.body);
  const valueOf = boxes.shown;
  const type = (key: string, v: string) => {
    const base = boxes.base(key);
    boxes.type(key, v);
    if (lines.has(key)) save.type(key, toLines(v), toLines(base), strs);
    else save.type(key, v.trim(), base, textOf);
  };
  const name = str(f.name) ?? '';
  const list = (key: string) => toLines(valueOf(key));
  const blank =
    !bodyText.trim() && !layout.sections.some((s) => 'key' in s && Array.isArray(f[s.key]) && (f[s.key] as unknown[]).length > 0);
  // Something to read from is read first; one with nothing in it yet starts with writing.
  const [editing, setEditing] = useState(!layout.read || blank);

  // What was typed is saved first, so Undo brings back all of it.
  const remove = async () => {
    await save.flush();
    if (await removeWithUndo(layout.what, () => records.remove(id), records.restore)) onBack();
  };
  const words = useTopActions(capital(layout.what), [
    ...(layout.read
      ? [
          {
            label: editing ? 'Done' : 'Edit',
            icon: (editing ? ['check', 'checkmark'] : ['edit', 'pencil']) as [string, string],
            onPress: () => setEditing(!editing),
            top: true,
          },
        ]
      : []),
    { label: `Delete ${layout.what}`, icon: ['delete', 'trash'], danger: true, onPress: () => void remove() },
  ]);

  const row = (c: Control): Detail | null => {
    switch (c.kind) {
      case 'segment': {
        const cur = c.value(f);
        const options = c.options(f);
        return {
          key: c.label,
          label: c.label,
          value: options.find((o) => o.value === cur)?.label ?? 'None',
          editor: (
            <Segmented
              accessibilityLabel={c.label}
              stretch
              options={options}
              value={cur}
              onChange={(v) => void save.change((x) => c.pick(x, v, today))}
            />
          ),
        };
      }
      case 'chips': {
        const on = c.multi ? strs(f[c.key]) : [str(f[c.key]) ?? ''].filter(Boolean);
        // The owner's recipe categories, plus any this recipe still uses that were removed since.
        const options = c.options === 'food' ? [...new Set([...foodCats, ...on])] : c.options;
        return {
          key: c.key,
          label: c.label,
          value: on.map(valueLabel).join(', ') || 'None',
          editor: (
            <View style={styles.wrap}>
              {options.map((o) => (
                <Chip
                  key={o}
                  label={valueLabel(o)}
                  accessibilityLabel={valueLabel(o)}
                  selected={on.includes(o)}
                  onPress={() =>
                    void save.change((x) => {
                      if (!c.multi) return withValue(x, c.key, x[c.key] === o ? undefined : o);
                      const cur = strs(x[c.key]);
                      return withValue(x, c.key, cur.includes(o) ? cur.filter((y) => y !== o) : [...cur, o]);
                    })
                  }
                />
              ))}
            </View>
          ),
        };
      }
      case 'stars': {
        const n = ratingOf(f[c.key]);
        return {
          key: c.key,
          label: c.label,
          value: n ? `${n} ${n === 1 ? 'star' : 'stars'}` : 'None yet',
          editor: <Stars value={n} size={26} onChange={(v) => void save.change((x) => withValue(x, c.key, v || undefined))} />,
        };
      }
      case 'toggle': {
        const on = f[c.key] === true;
        return {
          key: c.key,
          label: c.label,
          value: on ? 'Yes' : 'No',
          editor: (
            <View style={styles.wrap}>
              <Chip
                label={on ? 'Yes' : 'No'}
                accessibilityLabel={c.label}
                selected={on}
                onPress={() => void save.change((x) => withValue(x, c.key, x[c.key] === true ? undefined : true))}
              />
            </View>
          ),
        };
      }
      case 'field': {
        if (c.show && !c.show(f)) return null;
        const v = valueOf(c.key);
        return {
          key: c.key,
          label: c.label,
          value: v || 'None',
          empty: !v,
          editor: (
            <>
              <TextField
                accessibilityLabel={c.label}
                placeholder={c.placeholder}
                value={v}
                onChangeText={(x) => type(c.key, x)}
                {...boxes.guard(c.key)}
              />
              {!c.action?.(v) && <LinksIn text={v} />}
            </>
          ),
        };
      }
    }
  };

  // Where the thing leads: its web page, its place on the map.
  const ways = layout.head.flatMap((c) => {
    const act = c.kind === 'field' ? c.action?.(valueOf(c.key)) : undefined;
    return act ? [act] : [];
  });
  const command = str(f.command);
  const buttons = (ways.length > 0 || !!command) && (
    <View style={[styles.wrap, { gap: 8 }]}>
      {ways.map((w) => (
        <Button key={w.label} label={w.label} variant="secondary" onPress={() => void Linking.openURL(w.url)} />
      ))}
      {!!command && <Button label="Copy the command" variant="secondary" onPress={() => void Clipboard.setStringAsync(command)} />}
    </View>
  );

  const area = (key: string, label: string, placeholder: string, minHeight?: number) => (
    <PlainArea
      label={label}
      placeholder={placeholder}
      value={valueOf(key)}
      onChangeText={(x) => type(key, x)}
      guard={boxes.guard(key)}
      minHeight={minHeight}
    />
  );
  const section = (s: Section, i: number) => {
    if ('show' in s && s.show && !s.show(f)) return null;
    switch (s.kind) {
      case 'lines':
      case 'text':
        return (
          <View key={i} style={styles.section}>
            <SectionTitle title={s.label} />
            <GlassCard style={styles.text}>
              {area(s.key, s.label, s.placeholder)}
              <LinksIn text={valueOf(s.key)} />
            </GlassCard>
          </View>
        );
      case 'body':
        return (
          <View key={i} style={styles.section}>
            <SectionTitle title={s.label} />
            <GlassCard style={styles.text}>
              <PlainArea
                label={s.label}
                placeholder={s.placeholder(f)}
                value={bodyText}
                onChangeText={(x) => {
                  setBodyText(x);
                  save.typeBody(x, bodyBase);
                }}
                guard={bodyGuard}
                minHeight={90}
              />
              <LinksIn text={bodyText} />
            </GlassCard>
          </View>
        );
      case 'checklist':
        return (
          <Checklist
            key={i}
            label={s.label}
            items={practiceOf(f[s.key])}
            onChange={(list, base) => save.type(s.key, list, base, practiceOf)}
            onNow={() => void save.flush()}
          />
        );
      case 'chapters':
        return (
          <Chapters
            key={i}
            chapters={chaptersOf(f[s.key])}
            onChange={(list, base) => save.type(s.key, list, base, chaptersOf)}
            onNow={() => void save.flush()}
          />
        );
    }
  };

  const url = coverUrl(f.cover);
  const upright = !!layout.cover && layout.cover.ratio < 1;
  // On the phone a photo goes across the page, a book's cover stands beside the name.
  const across = !!layout.cover && !upright && !wide;
  const cover = layout.cover && (upright || url || layout.read) && (
    <View style={{ width: across ? '100%' : upright ? 110 : 168 }}>
      {url || upright ? (
        <Cover title={name || 'Untitled'} sub={layout.cover.sub(f)} url={url} ratio={layout.cover.ratio} radius={upright ? 8 : 16} big />
      ) : (
        <NoPhoto icon="FOOD.webp" height={across ? 140 : 126} />
      )}
    </View>
  );

  const paper = usePaper('content');
  return (
    <PageScroll
      {...paper}
      title={name}
      plain={layout.read}
      contentContainerStyle={[styles.content, { gap: t.space.md }]}
      keyboardShouldPersistTaps="handled"
    >
      {words}
      <View style={[styles.head, { gap: t.space.lg }, across && styles.over]}>
        {cover}
        <View style={!across && styles.names}>
          <TitleField name={name} label={layout.nameLabel} onType={(v, base) => save.type('name', v, base, textOf)} />
          <Text style={[styles.facts, { color: t.onWall2 }]}>{layout.facts(f, today)}</Text>
        </View>
      </View>
      {layout.lead && <GlassCard style={styles.text}>{area(layout.lead.key, layout.lead.label, layout.lead.placeholder)}</GlassCard>}
      {editing ? (
        <>
          {layout.head.length > 0 && <DetailRows testID="details" rows={layout.head.flatMap((c) => row(c) ?? [])} />}
          {buttons}
          {layout.sections.map(section)}
        </>
      ) : (
        <>
          <Reading beside={wide} title="Ingredients" lines={list('ingredients')} steps={list('steps')} />
          {!!bodyText.trim() && (
            <View style={styles.section}>
              <SectionTitle title="Notes" />
              <GlassCard style={styles.text}>
                <Text selectable style={[styles.words, { color: t.ink }]}>
                  {bodyText.trim()}
                </Text>
                <LinksIn text={bodyText} />
              </GlassCard>
            </View>
          )}
          {buttons}
        </>
      )}
    </PageScroll>
  );
}

/** A recipe to cook from: the ingredients, and the numbered steps beside them where there is room. */
function Reading({ beside, title, lines, steps }: { beside: boolean; title: string; lines: string[]; steps: string[] }) {
  const t = useTheme();
  return (
    <View style={beside ? styles.beside : styles.under}>
      {lines.length > 0 && (
        <View style={beside && { flex: 2, minWidth: 0 }}>
          <ToBuyPicker title={title} lines={lines}>
            <GlassCard style={ROWS_PAD}>
              <Lines>
                {lines.map((l, i) => (
                  <Text key={i} selectable style={[styles.line, { color: t.ink }]}>
                    {l}
                  </Text>
                ))}
              </Lines>
            </GlassCard>
          </ToBuyPicker>
        </View>
      )}
      {steps.length > 0 && (
        <View style={[styles.section, beside && { flex: 3, minWidth: 0 }]}>
          <SectionTitle title="Steps" />
          <GlassCard style={[styles.text, { gap: 14 }]}>
            {steps.map((x, i) => (
              <View key={i} style={styles.step}>
                <Text style={[styles.number, { color: t.link }]}>{i + 1}</Text>
                <Text selectable style={[styles.words, { color: t.ink, flex: 1 }]}>
                  {x}
                </Text>
              </View>
            ))}
          </GlassCard>
        </View>
      )}
    </View>
  );
}

/** "To put into practice": tick, edit, add, remove. */
function Checklist({
  label,
  items,
  onChange,
  onNow,
}: {
  label: string;
  items: PracticeItem[];
  /** The list as it is now, and as it was before the changes made here. */
  onChange: (l: PracticeItem[], base: PracticeItem[]) => void;
  /** Saves the last change at once. */
  onNow: () => void;
}) {
  const t = useTheme();
  const [list, setList, guard, base] = useTyped(items);
  const set = (next: PracticeItem[], now: boolean) => {
    setList(next);
    onChange(
      next.filter((x) => x.text.trim()),
      base,
    );
    if (now) onNow();
  };
  const open = list.filter((x) => !x.done && x.text.trim()).length;
  return (
    <View style={styles.section}>
      <SectionTitle
        title={label}
        note={open > 0 ? `${open} open` : undefined}
        right={<TextButton label="New step" accessibilityLabel="Add item" onPress={() => setList([...list, { text: '', done: false }])} />}
      />
      <GlassCard style={styles.text}>
        {!list.length && <Text style={[styles.words, { color: t.mute }]}>Nothing yet.</Text>}
        {list.map((x, i) => (
          <View key={i} style={[styles.checkRow, { borderTopColor: t.line }]}>
            <Tick
              on={x.done}
              label={x.text || `Item ${i + 1}`}
              onPress={() =>
                set(
                  list.map((y, j) => (j === i ? { ...y, done: !y.done } : y)),
                  true,
                )
              }
            />
            <TextField
              accessibilityLabel={`Item ${i + 1}`}
              value={x.text}
              onChangeText={(v) =>
                set(
                  list.map((y, j) => (j === i ? { ...y, text: v } : y)),
                  false,
                )
              }
              {...guard}
              containerStyle={{ flex: 1 }}
              style={x.done ? { textDecorationLine: 'line-through', color: t.mute } : undefined}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove item ${i + 1}`}
              onPress={() =>
                set(
                  list.filter((_, j) => j !== i),
                  true,
                )
              }
              hitSlop={8}
            >
              <Text style={{ color: t.mute, fontSize: 18 }}>×</Text>
            </Pressable>
          </View>
        ))}
      </GlassCard>
    </View>
  );
}

export function Tick({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      onPress={onPress}
      hitSlop={8}
      style={[styles.tick, on && { backgroundColor: t.success }]}
    >
      {on && <Text style={{ color: t.onFill, fontSize: 12, fontWeight: '800' }}>✓</Text>}
    </Pressable>
  );
}

/** A book's chapters: name, summary, notes; add and remove. */
function Chapters({
  chapters,
  onChange,
  onNow,
}: {
  chapters: Chapter[];
  onChange: (l: Chapter[], base: Chapter[]) => void;
  onNow: () => void;
}) {
  const t = useTheme();
  const [list, setList, guard, base] = useTyped(chapters);
  const clean = (l: Chapter[]) =>
    l.map((c) => Object.fromEntries(Object.entries(c).filter(([, v]) => typeof v === 'string' && v.trim())) as Chapter);
  const edit = (i: number, key: keyof Chapter, v: string) => {
    const next = list.map((c, j) => (j === i ? { ...c, [key]: v } : c));
    setList(next);
    onChange(clean(next), base);
  };
  return (
    <View style={styles.section}>
      <SectionTitle
        title="Chapters"
        note={list.length ? String(list.length) : undefined}
        right={
          <TextButton
            label="Add chapter"
            onPress={() => {
              const next = [...list, {}];
              setList(next);
              onChange(clean(next), base);
              onNow();
            }}
          />
        }
      />
      <GlassCard style={{ gap: t.space.sm }}>
        {list.map((c, i) => (
          <View key={i} style={[styles.chapter, { borderTopColor: t.line, gap: 6 }]}>
            <View style={styles.fieldRow}>
              <View style={styles.badge}>
                <Text style={{ color: t.onFill, fontWeight: '700', fontSize: 12 }}>{String(i + 1)}</Text>
              </View>
              <TextField
                accessibilityLabel={`Chapter ${i + 1} name`}
                placeholder="Name"
                value={c.name ?? ''}
                onChangeText={(v) => edit(i, 'name', v)}
                {...guard}
                containerStyle={{ flex: 1 }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove chapter ${i + 1}`}
                onPress={() => {
                  const next = list.filter((_, j) => j !== i);
                  setList(next);
                  onChange(clean(next), base);
                  onNow();
                }}
                hitSlop={8}
              >
                <Text style={{ color: t.mute, fontSize: 18 }}>×</Text>
              </Pressable>
            </View>
            <TextField
              accessibilityLabel={`Chapter ${i + 1} summary`}
              multiline
              placeholder="Summary"
              value={c.summary ?? ''}
              onChangeText={(v) => edit(i, 'summary', v)}
              {...guard}
            />
            <TextField
              accessibilityLabel={`Chapter ${i + 1} notes`}
              multiline
              placeholder="Notes, one per line"
              value={c.notes ?? ''}
              onChangeText={(v) => edit(i, 'notes', v)}
              {...guard}
            />
          </View>
        ))}
        {!list.length && <Text style={[styles.words, { color: t.mute }]}>No chapters yet.</Text>}
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'flex-end' },
  over: { flexDirection: 'column', alignItems: 'stretch' },
  names: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  facts: { fontSize: 14, lineHeight: 20 },
  section: { gap: 6 },
  text: { gap: 6 },
  words: { fontSize: 16, lineHeight: 24 },
  beside: { flexDirection: 'row', gap: 36 },
  under: { gap: 12 },
  line: { fontSize: 16, lineHeight: 22, paddingVertical: 11 },
  step: { flexDirection: 'row', gap: 12 },
  number: { fontSize: 16, lineHeight: 24, fontWeight: '700', minWidth: 16 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 6 },
  tick: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#34c759', alignItems: 'center', justifyContent: 'center' },
  chapter: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  badge: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#1a73e8', alignItems: 'center', justifyContent: 'center' },
});
