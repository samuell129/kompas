// One collection item (a book, recipe, tip, film/series/album, place, tool or Interesting note): a head
// card with the cover beside its controls, then the sections its layout lists. Choices save at once;
// typed text saves after a short pause and when the page closes.
import type { Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Pressable } from '../ui/Pressable';
import type { IndexEntry } from '../data/fileIndex';
import { dayKey } from '../days/dates';
import { withValue, type RecordFields } from '../records/records';
import { useRecordById, useRecords } from '../records/useRecords';
import { removeWithUndo } from '../records/removeWithUndo';
import { Button, Chip, TextField } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { LinksIn } from '../ui/LinksIn';
import { MissingRecord } from '../ui/MissingRecord';
import { usePageHide } from '../ui/usePageHide';
import { useTheme } from '../ui/useTheme';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { coverUrl, practiceOf, ratingOf, str, strs, valueLabel, type Chapter, type PracticeItem } from './collectionsModel';
import { Cover, Stars } from './collectionsUi';
import { useFoodCategories } from './FoodCategories';
import { LAYOUTS, type Control, type Layout, type Section } from './itemLayouts';
import { PageScroll } from '../ui/PageScroll';
import { saveOrTell } from '../ui/notice';

type Nav = { onBack: () => void; onOpen?: (href: Href) => void };
const PAUSE_MS = 400;

export function ItemScreen({ id, onBack }: { id: string } & Nav) {
  const entry = useRecordById(id);
  const layout = entry && LAYOUTS[entry.folder];
  if (!entry || !layout) return <MissingRecord what="item" onBack={onBack} />;
  return <ItemForm key={id} entry={entry} layout={layout} onBack={onBack} />;
}

/** Saves typed values after a pause (any value: text or a list), choices at once. */
function useSaver(id: string) {
  const records = useRecords();
  const pending = useRef(new Map<string, unknown>());
  const body = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const entries = [...pending.current.entries()];
    const text = body.current;
    pending.current.clear();
    body.current = null;
    const write = (job: () => Promise<void>) => saveOrTell('Changes not saved', job, { key: id });
    if (entries.length) await write(() => records.update(id, (f) => entries.reduce((acc, [k, v]) => withValue(acc, k, v), f)));
    if (text !== null) await write(() => records.setBody(id, text));
  }, [id, records]);
  const wait = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), PAUSE_MS);
  };
  useEffect(() => () => void flush(), [flush]);
  usePageHide(() => void flush());
  return {
    later: (key: string, value: unknown) => {
      pending.current.set(key, value);
      wait();
    },
    now: async (fn: (f: RecordFields) => RecordFields) => {
      await flush();
      await saveOrTell('Changes not saved', () => records.update(id, fn), { key: id });
    },
    body: (text: string) => {
      body.current = text;
      wait();
    },
    flush,
  };
}

const textOf = (v: unknown): string => (Array.isArray(v) ? v.join(', ') : (str(v) ?? ''));
const toLines = (s: string) =>
  s
    .split('\n')
    .map((l) => l.replace(/^\s*\d+[.)]\s*/, '').trim())
    .filter(Boolean);

function ItemForm({ entry, layout, onBack }: { entry: IndexEntry; layout: Layout } & Nav) {
  const t = useTheme();
  const foodCats = useFoodCategories();
  const wide = useWindowDimensions().width >= 600;
  const id = String(entry.fields.id ?? entry.localId);
  const f = entry.fields;
  const records = useRecords();
  const save = useSaver(id);
  const today = dayKey(new Date());
  // What is typed stays on screen while it waits to be saved.
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [bodyText, setBodyText] = useState(entry.body);
  const valueOf = (key: string) => typed[key] ?? textOf(f[key]);
  const type = (key: string, v: string) => {
    setTyped((x) => ({ ...x, [key]: v }));
    if (key !== 'name' || v.trim()) save.later(key, v.trim());
  };
  const name = valueOf('name');

  // What was typed is saved first, so Undo brings back all of it.
  const remove = async () => {
    await save.flush();
    if (await removeWithUndo(layout.what, () => records.remove(id), records.restore)) onBack();
  };

  const control = (c: Control, i: number) => {
    switch (c.kind) {
      case 'segment': {
        const cur = c.value(f);
        return (
          <View key={i} style={{ gap: 4 }}>
            {!!c.label && <Text style={[t.type.small, { color: t.mute }]}>{c.label}</Text>}
            <View style={[styles.seg, { backgroundColor: t.glass2 }]} accessibilityRole="radiogroup">
              {c.options(f).map((o) => (
                <Pressable
                  key={o.value}
                  accessibilityRole="radio"
                  accessibilityLabel={o.label}
                  accessibilityState={{ checked: cur === o.value }}
                  onPress={() => {
                    setTyped({});
                    void save.now((x) => c.pick(x, o.value, today));
                  }}
                  style={[styles.segItem, cur === o.value && { backgroundColor: t.link }]}
                >
                  <Text numberOfLines={1} style={[t.type.small, { color: cur === o.value ? t.onFill : t.ink, fontWeight: '600' }]}>
                    {o.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        );
      }
      case 'chips': {
        const list = c.multi ? strs(f[c.key]) : [str(f[c.key]) ?? ''];
        // The owner's recipe categories, plus any this recipe still uses that were removed since.
        const options = c.options === 'food' ? [...new Set([...foodCats, ...list.filter(Boolean)])] : c.options;
        return (
          <View key={i} style={{ gap: 4 }}>
            {!!c.label && <Text style={[t.type.small, { color: t.mute }]}>{c.label}</Text>}
            <View style={styles.wrap}>
              {options.map((o) => (
                <Chip
                  key={o}
                  label={valueLabel(o)}
                  accessibilityLabel={valueLabel(o)}
                  selected={list.includes(o)}
                  onPress={() =>
                    void save.now((x) => {
                      if (!c.multi) return withValue(x, c.key, x[c.key] === o ? undefined : o);
                      const cur = strs(x[c.key]);
                      return withValue(x, c.key, cur.includes(o) ? cur.filter((y) => y !== o) : [...cur, o]);
                    })
                  }
                />
              ))}
            </View>
          </View>
        );
      }
      case 'stars':
        return (
          <Stars key={i} value={ratingOf(f[c.key])} size={24} onChange={(n) => void save.now((x) => withValue(x, c.key, n || undefined))} />
        );
      case 'toggle':
        return (
          <View key={i} style={styles.wrap}>
            <Chip
              label={f[c.key] === true ? c.on : c.on.replace('★', '☆')}
              accessibilityLabel={c.label}
              selected={f[c.key] === true}
              onPress={() => void save.now((x) => withValue(x, c.key, x[c.key] === true ? undefined : true))}
            />
          </View>
        );
      case 'note': {
        const text = c.text(f, today);
        return text ? (
          <Text key={i} style={[t.type.small, { color: t.mute }]}>
            {text}
          </Text>
        ) : null;
      }
      case 'field': {
        if (c.show && !c.show(f)) return null;
        const v = valueOf(c.key);
        const act = c.action?.(v);
        return (
          <View key={i} style={[{ gap: 4 }, c.half && { flexBasis: '45%', flexGrow: 1 }]}>
            <Text style={[t.type.small, { color: t.mute }]}>{c.label}</Text>
            <View style={styles.fieldRow}>
              <TextField
                accessibilityLabel={c.label}
                placeholder={c.placeholder}
                value={v}
                onChangeText={(x) => type(c.key, x)}
                containerStyle={{ flex: 1 }}
              />
              {act && <Button label={act.label} variant="secondary" onPress={() => void Linking.openURL(act.url)} />}
            </View>
            {!act && <LinksIn text={v} />}
          </View>
        );
      }
    }
  };

  // Fields marked half sit two to a row.
  const controls: React.ReactNode[] = [];
  let halves: React.ReactNode[] = [];
  layout.head.forEach((c, i) => {
    const node = control(c, i);
    if (c.kind === 'field' && c.half && (!c.show || c.show(f))) {
      halves.push(node);
      if (halves.length === 2) {
        controls.push(
          <View key={`h${i}`} style={[styles.wrap, { gap: t.space.sm }]}>
            {halves}
          </View>,
        );
        halves = [];
      }
      return;
    }
    if (halves.length) {
      controls.push(
        <View key={`h${i}-`} style={[styles.wrap, { gap: t.space.sm }]}>
          {halves}
        </View>,
      );
      halves = [];
    }
    controls.push(node);
  });
  if (halves.length)
    controls.push(
      <View key="hl" style={[styles.wrap, { gap: t.space.sm }]}>
        {halves}
      </View>,
    );

  const section = (s: Section, i: number) => {
    if ('show' in s && s.show && !s.show(f)) return null;
    switch (s.kind) {
      case 'lines': {
        const v =
          typed[s.key] ??
          strs(f[s.key])
            .map((l, n) => (s.numbered ? `${n + 1}. ${l}` : l))
            .join('\n');
        return (
          <GlassCard key={i} style={{ gap: 6 }}>
            <Text style={[t.type.section, { color: t.ink }]}>{s.label}</Text>
            <TextField
              accessibilityLabel={s.label}
              multiline
              placeholder={s.placeholder}
              value={v}
              onChangeText={(x) => {
                setTyped((y) => ({ ...y, [s.key]: x }));
                save.later(s.key, toLines(x));
              }}
              style={styles.area}
            />
          </GlassCard>
        );
      }
      case 'text':
        return (
          <GlassCard key={i} style={{ gap: 6 }}>
            <Text style={[t.type.section, { color: t.ink }]}>{s.label}</Text>
            <TextField
              accessibilityLabel={s.label}
              multiline
              placeholder={s.placeholder}
              value={valueOf(s.key)}
              onChangeText={(x) => type(s.key, x)}
            />
            <LinksIn text={valueOf(s.key)} />
          </GlassCard>
        );
      case 'body':
        return (
          <GlassCard key={i} style={{ gap: 6 }}>
            <Text style={[t.type.section, { color: t.ink }]}>{s.label}</Text>
            <TextField
              accessibilityLabel={s.label}
              multiline
              placeholder={s.placeholder(f)}
              value={bodyText}
              onChangeText={(x) => {
                setBodyText(x);
                save.body(x);
              }}
              style={[styles.area, { minHeight: 160 }]}
            />
            <LinksIn text={bodyText} />
          </GlassCard>
        );
      case 'checklist':
        return (
          <Checklist
            key={i}
            label={s.label}
            items={practiceOf(f[s.key])}
            onChange={(list) => save.later(s.key, list)}
            onNow={(list) => void save.now((x) => withValue(x, s.key, list))}
          />
        );
      case 'chapters':
        return (
          <Chapters
            key={i}
            chapters={(Array.isArray(f[s.key]) ? (f[s.key] as Chapter[]) : []).filter((c) => c && typeof c === 'object')}
            onChange={(list) => save.later(s.key, list)}
            onNow={(list) => void save.now((x) => withValue(x, s.key, list))}
          />
        );
    }
  };

  const coverSide = layout.cover && (
    <View style={{ width: wide ? (layout.cover.ratio < 1 ? 150 : 260) : layout.cover.ratio < 1 ? 110 : '100%' }}>
      <Cover title={name || 'Untitled'} sub={layout.cover.sub(f)} url={coverUrl(f.cover)} ratio={layout.cover.ratio} radius={12} big />
    </View>
  );

  return (
    <PageScroll title={name} contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <Text style={[t.type.small, { color: t.onWall2, fontWeight: '600' }]}>{layout.label(f)}</Text>
      <GlassCard style={{ gap: t.space.md }}>
        <TextField
          accessibilityLabel={layout.nameLabel}
          placeholder={layout.nameLabel}
          value={name}
          onChangeText={(x) => type('name', x)}
          style={styles.name}
        />
        <View style={[styles.head, { gap: t.space.md }, !wide && layout.cover && layout.cover.ratio >= 1 && { flexDirection: 'column' }]}>
          {coverSide}
          <View style={{ flex: 1, minWidth: 0, gap: t.space.md, width: '100%' }}>{controls}</View>
        </View>
      </GlassCard>
      {layout.sections.map(section)}
      <View style={styles.wrap}>
        <Button label={`Delete ${layout.what}`} variant="danger" onPress={() => void remove()} />
      </View>
    </PageScroll>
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
  onChange: (l: PracticeItem[]) => void;
  onNow: (l: PracticeItem[]) => void;
}) {
  const t = useTheme();
  const [list, setList] = useState(items);
  const set = (next: PracticeItem[], now: boolean) => {
    setList(next);
    (now ? onNow : onChange)(next.filter((x) => x.text.trim()));
  };
  const open = list.filter((x) => !x.done && x.text.trim()).length;
  return (
    <GlassCard style={{ gap: 4 }}>
      <View style={styles.titleRow}>
        <Text style={[t.type.section, { color: t.ink, flex: 1 }]}>{label}</Text>
        {open > 0 && <Text style={[t.type.small, { color: t.mute }]}>{`${open} open`}</Text>}
      </View>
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
      <View style={styles.wrap}>
        <Button label="Add item" variant="secondary" onPress={() => setList([...list, { text: '', done: false }])} />
      </View>
    </GlassCard>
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
function Chapters({ chapters, onChange, onNow }: { chapters: Chapter[]; onChange: (l: Chapter[]) => void; onNow: (l: Chapter[]) => void }) {
  const t = useTheme();
  const [list, setList] = useState<Chapter[]>(chapters.map((c) => ({ name: str(c.name), summary: str(c.summary), notes: str(c.notes) })));
  const clean = (l: Chapter[]) =>
    l.map((c) => Object.fromEntries(Object.entries(c).filter(([, v]) => typeof v === 'string' && v.trim())) as Chapter);
  const edit = (i: number, key: keyof Chapter, v: string) => {
    const next = list.map((c, j) => (j === i ? { ...c, [key]: v } : c));
    setList(next);
    onChange(clean(next));
  };
  return (
    <GlassCard style={{ gap: t.space.sm }}>
      <View style={styles.titleRow}>
        <Text style={[t.type.section, { color: t.ink, flex: 1 }]}>Chapters</Text>
        <Button
          label="Add chapter"
          variant="secondary"
          onPress={() => {
            const next = [...list, {}];
            setList(next);
            onNow(clean(next));
          }}
        />
      </View>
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
              containerStyle={{ flex: 1 }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove chapter ${i + 1}`}
              onPress={() => {
                const next = list.filter((_, j) => j !== i);
                setList(next);
                onNow(clean(next));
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
          />
          <TextField
            accessibilityLabel={`Chapter ${i + 1} notes`}
            multiline
            placeholder="Notes, one per line"
            value={c.notes ?? ''}
            onChangeText={(v) => edit(i, 'notes', v)}
          />
        </View>
      ))}
      {!list.length && <Text style={[t.type.small, { color: t.mute }]}>No chapters yet.</Text>}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  name: { fontSize: 24, fontWeight: '700' },
  head: { flexDirection: 'row', alignItems: 'flex-start' },
  seg: { flexDirection: 'row', borderRadius: 10, padding: 2 },
  segItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 4,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOpacity: 0,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  area: { minHeight: 110, textAlignVertical: 'top', lineHeight: 22 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 6 },
  tick: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#34c759', alignItems: 'center', justifyContent: 'center' },
  chapter: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  badge: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#1a73e8', alignItems: 'center', justifyContent: 'center' },
});
