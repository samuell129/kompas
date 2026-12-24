// Tools (spec 8.17, inventory 6, owner's draft stage7-travel-tools.png): search, category chips, the
// pinned tools, To sort (tools without a category, with a picker), then one card per category. A tool
// card copies its install command and opens its address.
import * as Clipboard from 'expo-clipboard';
import type { Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { withValue } from '../records/records';
import { useRecords } from '../records/useRecords';
import { Card } from '../ui/Card';
import { CardGrid, Span } from '../ui/CardGrid';
import { Chip, TextField } from '../ui/controls';
import { useTheme } from '../ui/useTheme';
import { Count, Empty, FilterChips, NewSheet } from '../god/godUi';
import {
  CATEGORY_EMOJI,
  COLLECTION_FOLDERS,
  TOOL_CATEGORIES,
  byName,
  plural,
  sortToolCategories,
  toTool,
  toolMatches,
  type Tool,
} from './collectionsModel';
import { Hub, itemHref, useCollection } from './collectionsUi';
import { saveOrTell } from '../ui/notice';
import { underWhite } from '../ui/readable';

const BADGE_COLORS = ['#5856d6', '#ff9500', '#0066cc', '#34c759', '#ff3b30', '#30b0c7', '#af52de'];
const badgeColor = (name: string) => BADGE_COLORS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % BADGE_COLORS.length];

export function ToolsScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useTheme();
  const records = useRecords();
  const all = useCollection(COLLECTION_FOLDERS.tools, toTool);
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('all');
  const [adding, setAdding] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(null), 1500);
    return () => clearTimeout(id);
  }, [copied]);

  const cats = sortToolCategories(all.flatMap((x) => (x.category ? [x.category] : [])));
  const tools = all.filter((x) => toolMatches(x, query) && (cat === 'all' || x.category === cat)).sort(byName);
  const pinned = tools.filter((x) => x.pinned);
  const unsorted = cat === 'all' ? tools.filter((x) => !x.category) : [];
  const shownCats = cat === 'all' ? cats : [cat];
  const open = (id: string) => onOpen(itemHref(id));

  const set = (x: Tool, key: string, value: unknown) =>
    void saveOrTell('Tool not saved', () => records.update(x.id, (f) => withValue(f, key, value)), { key: x.id });
  const copy = (x: Tool) =>
    void Clipboard.setStringAsync(x.command ?? '')
      .then(() => setCopied(x.id))
      .catch((e) => console.warn('Copy failed', e));

  const create = async (v: Record<string, string>) => {
    const category = adding || v.category || undefined;
    setAdding(null);
    const id = await records.create(COLLECTION_FOLDERS.tools, 'tool', v.name, { name: v.name, category, url: v.url, what: v.what }, '');
    onOpen(itemHref(id));
  };

  const card = (x: Tool) => (
    <View key={x.id} style={[styles.tool, { borderTopColor: t.line }]}>
      <View style={[styles.badge, { backgroundColor: underWhite(badgeColor(x.name)) }]}>
        <Text style={styles.badgeText}>{x.name.slice(0, 1).toUpperCase()}</Text>
      </View>
      <Pressable accessibilityRole="link" accessibilityLabel={x.name} onPress={() => open(x.id)} style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>
          {x.name}
        </Text>
        {!!x.what && (
          <Text numberOfLines={2} style={[t.type.small, { color: t.mute }]}>
            {x.what}
          </Text>
        )}
        {!!x.host && <Text style={[t.type.small, { color: t.link }]}>{x.host}</Text>}
        {!!x.command && (
          <Text numberOfLines={1} style={[styles.command, { color: t.ink, backgroundColor: t.glass2 }]}>
            {x.command}
          </Text>
        )}
      </Pressable>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={x.pinned ? `Unpin ${x.name}` : `Pin ${x.name}`}
          onPress={() => set(x, 'pinned', x.pinned ? undefined : true)}
          hitSlop={8}
        >
          <Text style={{ fontSize: 18, color: x.pinned ? t.rating : t.mute }}>{x.pinned ? '★' : '☆'}</Text>
        </Pressable>
        {!!x.command && (
          <Pressable accessibilityRole="button" accessibilityLabel={`Copy ${x.command}`} onPress={() => copy(x)} hitSlop={6}>
            <Text style={[t.type.small, { color: t.link, fontWeight: '600' }]}>{copied === x.id ? 'Copied' : 'Copy'}</Text>
          </Pressable>
        )}
        {!!x.url && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open ${x.name}`}
            onPress={() => void Linking.openURL(x.url!)}
            hitSlop={6}
          >
            <Text style={[t.type.small, { color: t.link, fontWeight: '600' }]}>Open ↗</Text>
          </Pressable>
        )}
      </View>
    </View>
  );

  return (
    <Hub
      picture="TOOLS.webp"
      title="Tools"
      sub={`${plural(all.length, 'tool')} in ${plural(cats.length, 'category', 'categories')}`}
      action={{ label: 'New tool', onPress: () => setAdding(''), phone: { in: 'new', name: 'Tool', icon: ['build', 'wrench'] } }}
    >
      <TextField
        accessibilityLabel="Find a tool"
        placeholder="Find a tool, an address or a command"
        value={query}
        onChangeText={setQuery}
      />
      {cats.length > 0 && (
        <FilterChips
          options={[{ value: 'all', label: 'All' }, ...cats.map((c) => ({ value: c, label: c }))]}
          value={cat}
          onChange={setCat}
        />
      )}
      <CardGrid>
        {pinned.length > 0 && (
          <Span s={unsorted.length ? 6 : 12}>
            <Card title="★ Pinned" right={<Count n={pinned.length} />} style={{ flex: 1 }}>
              <View testID="pinned">{pinned.map(card)}</View>
            </Card>
          </Span>
        )}
        {unsorted.length > 0 && (
          <Span s={pinned.length ? 6 : 12}>
            <Card title="To sort" right={<Count n={unsorted.length} />} style={{ flex: 1 }}>
              <View testID="to-sort">
                {unsorted.map((x) => (
                  <View key={x.id} style={{ gap: 6 }}>
                    {card(x)}
                    <View style={styles.wrap}>
                      {TOOL_CATEGORIES.map((c) => (
                        <Chip key={c} label={c} accessibilityLabel={c} selected={false} onPress={() => set(x, 'category', c)} />
                      ))}
                    </View>
                  </View>
                ))}
              </View>
            </Card>
          </Span>
        )}
        {shownCats.map((c) => {
          const list = tools.filter((x) => x.category === c);
          if (!list.length && query) return null;
          return (
            <Span key={c} s={6}>
              <Card
                title={`${CATEGORY_EMOJI[c] ?? '•'} ${c}`}
                right={
                  <Pressable accessibilityRole="button" accessibilityLabel={`Add to ${c}`} onPress={() => setAdding(c)} hitSlop={8}>
                    <Text style={[t.type.small, { color: t.onWallLink, fontWeight: '600' }]}>+ Add</Text>
                  </Pressable>
                }
                style={{ flex: 1 }}
                testID={`category-${c}`}
              >
                <View>
                  {list.map(card)}
                  {!list.length && <Empty text="Nothing here yet." />}
                </View>
              </Card>
            </Span>
          );
        })}
        {!tools.length && (
          <Span s={12}>
            <Card title="Tools">
              <Empty
                text={all.length ? 'No tool matches.' : 'No tools yet.'}
                action={all.length ? undefined : { label: 'Add a tool', onPress: () => setAdding('') }}
              />
            </Card>
          </Span>
        )}
      </CardGrid>
      {adding !== null && (
        <NewSheet
          title={adding ? `New tool in ${adding}` : 'New tool'}
          fields={[
            { key: 'name', label: 'Name', required: true },
            { key: 'url', label: 'Web address', placeholder: 'https://…' },
            { key: 'what', label: 'What it’s for' },
            ...(adding ? [] : [{ key: 'category', label: 'Category', options: TOOL_CATEGORIES.map((c) => ({ value: c, label: c })) }]),
          ]}
          onCreate={(v) => void create(v)}
          onClose={() => setAdding(null)}
        />
      )}
    </Hub>
  );
}

const styles = StyleSheet.create({
  tool: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 8 },
  badge: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  command: {
    fontFamily: 'monospace',
    fontSize: 12,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 4,
    alignSelf: 'flex-start',
    overflow: 'hidden',
  },
  actions: { alignItems: 'flex-end', gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingLeft: 42, paddingBottom: 6 },
});
