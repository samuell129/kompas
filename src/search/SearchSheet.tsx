// Phase 3, option 1A / 2A (draft docs/mockups/search.png): the search box. Ctrl/⌘+K on the PC or the
// magnifier on Home opens it over the page; on the phone it fills the screen. Arrow keys move, Enter
// opens, Esc closes. Mounted once in the root layout; it listens on the shortcut bus.
import type { Href } from 'expo-router';
import { useContext, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { SymbolView } from 'expo-symbols';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { useMonthEvents } from '../calendar/EventsProvider';
import { tintFill } from '../calendar/tint';
import { useIndex } from '../data/useIndex';
import { highlight } from '../notes/noteSearch';
import { GlassCard } from '../ui/glass';
import { onShortcut } from '../ui/shortcuts';
import { useTheme } from '../ui/useTheme';
import { recentKeys, rememberOpened } from './recent';
import { docsFromEvents, docsFromIndex, searchAll, type SearchDoc, type SearchHit, type SearchKind } from './search';

const PHONE_MAX = 600;
const EMPTY = 'Type to search notes, tasks, projects, goals, collections and events.';

const ICON: Record<SearchKind, [ios: string, web: string]> = {
  note: ['doc.text', 'description'],
  task: ['checkmark.circle', 'task_alt'],
  project: ['folder', 'folder'],
  goal: ['target', 'flag'],
  item: ['square.stack', 'collections_bookmark'],
  event: ['calendar', 'event'],
};

/** A year back to a year ahead: the calendar fetches by month, so search asks for its own months. */
export function searchMonths(now: Date): string[] {
  const out: string[] = [];
  for (let i = -12; i <= 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

export function SearchSheet({ onOpen }: { onOpen: (href: Href) => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => onShortcut('search', () => setOpen(true)), []);
  if (!open) return null;
  return <Sheet onOpen={onOpen} onClose={() => setOpen(false)} />;
}

function Sheet({ onOpen, onClose }: { onOpen: (href: Href) => void; onClose: () => void }) {
  const t = useTheme();
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0, bottom: 0 };
  const { width } = useWindowDimensions();
  const phone = width < PHONE_MAX;
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState(0);
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  const entries = useIndex((ix) => ix.all());
  const months = useMemo(() => searchMonths(new Date()), []);
  const { events } = useMonthEvents(months);
  const docs = useMemo(() => [...docsFromIndex(entries), ...docsFromEvents(events)], [entries, events]);

  const groups = useMemo(() => {
    if (query.trim()) return searchAll(docs, query, phone ? 4 : 5);
    const byKey = new Map(docs.map((d) => [d.key, d]));
    const recent = recentKeys()
      .map((k) => byKey.get(k))
      .filter((d): d is SearchDoc => !!d)
      .map((d): SearchHit => ({ ...d, snippet: '', score: 0 }));
    return recent.length ? [{ kind: 'note' as SearchKind, label: 'Recent', hits: recent, more: 0 }] : [];
  }, [docs, query, phone]);
  const flat = useMemo(() => groups.flatMap((g) => g.hits), [groups]);

  useEffect(() => {
    const id = setTimeout(() => input.current?.focus(), 50);
    return () => clearTimeout(id);
  }, []);

  const go = (hit: SearchHit | undefined) => {
    if (!hit) return;
    rememberOpened(hit.key);
    onClose();
    onOpen(hit.href);
  };

  const onKey = (e: { nativeEvent: { key: string }; preventDefault?: () => void }) => {
    const k = e.nativeEvent.key;
    if (k === 'ArrowDown' || k === 'ArrowUp') {
      e.preventDefault?.();
      if (!flat.length) return;
      setChosen((c) => (k === 'ArrowDown' ? (c + 1) % flat.length : (c - 1 + flat.length) % flat.length));
    } else if (k === 'Escape') {
      e.preventDefault?.();
      onClose();
    }
  };

  // Each group's first row's place in the flat list (the arrow keys count across groups).
  const starts = groups.map((_, gi) => groups.slice(0, gi).reduce((n, g) => n + g.hits.length, 0));
  const body = (
    <>
      <View style={[styles.fieldRow, { borderColor: t.fill, backgroundColor: t.solid ? t.solidCard : t.field }]}>
        <SymbolView name={{ ios: 'magnifyingglass', android: 'search', web: 'search' } as never} size={18} tintColor={t.mute} />
        <TextInput
          ref={input}
          accessibilityLabel="Search everything"
          // The row's blue border is the focus mark; the app-wide ring would draw a square inside it.
          {...({ dataSet: { ownFocus: '1' } } as object)}
          placeholder="Search everything"
          placeholderTextColor={t.mute}
          value={query}
          onChangeText={(q) => {
            setQuery(q);
            setChosen(0);
          }}
          onKeyPress={onKey}
          onSubmitEditing={() => go(flat[chosen])}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="go"
          style={[styles.input, { color: t.ink }]}
        />
        <Pressable accessibilityRole="button" accessibilityLabel={phone ? 'Cancel' : 'Close'} onPress={onClose} hitSlop={8}>
          {phone ? (
            <Text style={{ color: t.link, fontSize: 16 }}>Cancel</Text>
          ) : (
            <Text style={[styles.kbd, { color: t.mute, borderColor: t.line }]}>Esc</Text>
          )}
        </Pressable>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={phone ? { flex: 1 } : { maxHeight: 440 }}
        contentContainerStyle={{ paddingBottom: 6 }}
      >
        {groups.length === 0 && (
          <Text style={[styles.empty, { color: t.mute }]}>{query.trim() ? `Nothing matches “${query.trim()}”.` : EMPTY}</Text>
        )}
        {groups.map((g, gi) => (
          <View key={g.label}>
            <Text style={[styles.group, { color: t.mute }]}>{g.more ? `${g.label} (${g.hits.length + g.more})` : g.label}</Text>
            {g.hits.map((h, hi) => {
              const i = starts[gi] + hi;
              const on = i === chosen;
              const where = h.where || (g.label === 'Recent' ? KIND_WORD[h.kind] : '');
              return (
                <Pressable
                  key={h.key}
                  accessibilityRole="button"
                  accessibilityLabel={where ? `${h.title}, ${where}` : h.title}
                  accessibilityState={{ selected: on }}
                  onPress={() => go(h)}
                  onHoverIn={() => setChosen(i)}
                  style={[styles.hit, on && { backgroundColor: tintFill(t.fill, t.dark) }]}
                >
                  <SymbolView
                    name={{ ios: ICON[h.kind][0], android: ICON[h.kind][1], web: ICON[h.kind][1] } as never}
                    size={18}
                    tintColor={t.mute}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={[styles.title, { color: h.done ? t.mute : t.ink }]}>
                      {highlight(h.title, query).map((p, j) => (
                        <Text
                          key={j}
                          style={p.hit ? { backgroundColor: t.dark ? 'rgba(255,214,10,0.3)' : 'rgba(255,214,10,0.45)' } : undefined}
                        >
                          {p.text}
                        </Text>
                      ))}
                    </Text>
                    {!!h.snippet && (
                      <Text numberOfLines={1} style={[styles.snippet, { color: t.mute }]}>
                        {h.snippet}
                      </Text>
                    )}
                  </View>
                  {!!where && (
                    <Text numberOfLines={1} style={[styles.where, { color: t.mute }]}>
                      {where}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>
      {!phone && <Text style={[styles.foot, { color: t.mute, borderTopColor: t.line }]}>↑ ↓ to move, Enter to open, Esc to close</Text>}
    </>
  );

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      {phone ? (
        <View style={[styles.phone, { backgroundColor: t.wall.color, paddingTop: insets.top + 10, paddingBottom: insets.bottom }]}>
          {body}
        </View>
      ) : (
        <Pressable accessibilityRole="none" onPress={onClose} style={[styles.backdrop, { backgroundColor: 'rgba(0,0,0,0.3)' }]}>
          <Pressable accessibilityRole="none" onPress={() => undefined} style={styles.boxWrap}>
            <GlassCard floating style={styles.box}>
              {body}
            </GlassCard>
          </Pressable>
        </Pressable>
      )}
    </Modal>
  );
}

const KIND_WORD: Record<SearchKind, string> = {
  note: 'Note',
  task: 'Task',
  project: 'Project',
  goal: 'Goal',
  item: 'Item',
  event: 'Event',
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', paddingTop: 88, paddingHorizontal: 16 },
  boxWrap: { width: '100%', maxWidth: 600 },
  box: { gap: 6, padding: 10 },
  phone: { flex: 1, paddingHorizontal: 12, gap: 8 },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  input: { flex: 1, fontSize: 16, paddingVertical: 10, outlineStyle: 'none' } as object,
  kbd: { fontSize: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 1 },
  group: { fontSize: 12, marginTop: 10, marginBottom: 2, marginHorizontal: 8 },
  hit: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, paddingVertical: 7, borderRadius: 9, minHeight: 40 },
  title: { fontSize: 15 },
  snippet: { fontSize: 12, marginTop: 1 },
  where: { fontSize: 12, maxWidth: 160 },
  empty: { fontSize: 14, padding: 12 },
  foot: { fontSize: 12, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, paddingHorizontal: 6 },
});
