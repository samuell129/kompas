// Tools (spec 8.17; Apple redesign, 24 Dec 2026): the pinned tools, a group per category and the ones to sort; beside them
// the open tool, or every web page to open and every command to copy with one press.
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { withValue } from '../records/records';
import { useRecords } from '../records/useRecords';
import { ListPage } from '../ui/ListPage';
import { NavRow, RowGroup } from '../ui/Rows';
import { TextButton } from '../ui/SectionTitle';
import { useFind } from '../ui/useFind';
import { Chip } from '../ui/controls';
import { Count, Empty, FilterChips, GodRow, NewSheet } from '../god/godUi';
import {
  COLLECTION_FOLDERS,
  TOOL_CATEGORIES,
  byName,
  plural,
  sortToolCategories,
  toTool,
  toolMatches,
  type Tool,
} from './collectionsModel';
import { itemHref, useCollection, type CollectionPageProps } from './collectionsUi';
import { ItemScreen } from './ItemScreen';
import { saveOrTell } from '../ui/notice';
import { underWhite } from '../ui/readable';

const BADGE_COLORS = ['#5856d6', '#ff9500', '#0066cc', '#34c759', '#ff3b30', '#30b0c7', '#af52de'];
const badgeColor = (name: string) => BADGE_COLORS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % BADGE_COLORS.length];

export function ToolsScreen({ onOpen, open: openId, onClose }: CollectionPageProps) {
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

  const row = (x: Tool) => (
    <NavRow
      key={x.id}
      id={x.id}
      title={x.name}
      sub={[x.host ?? x.command, x.what].filter(Boolean).join(', ') || undefined}
      left={
        <View style={[styles.badge, { backgroundColor: underWhite(badgeColor(x.name)) }]}>
          <Text style={styles.badgeText}>{[...x.name][0]?.toUpperCase()}</Text>
        </View>
      }
      onPress={() => open(x.id)}
    />
  );
  const find = useFind({
    search: { label: 'Find a tool', placeholder: 'Find a tool, an address or a command', value: query, onChange: setQuery },
    filters: cats.length ? (
      <FilterChips
        inCard
        options={[{ value: 'all', label: 'All' }, ...cats.map((c) => ({ value: c, label: c }))]}
        value={cat}
        onChange={setCat}
      />
    ) : undefined,
    chosen: cat === 'all' ? '' : cat,
  });
  const commands = tools.filter((x) => x.command);
  const sites = tools.filter((x) => x.url).sort((a, b) => Number(b.pinned) - Number(a.pinned) || byName(a, b));

  return (
    <ListPage
      picture="TOOLS.webp"
      title="Tools"
      sub={`${plural(all.length, 'tool')} in ${plural(cats.length, 'category', 'categories')}`}
      action={{ label: 'New tool', onPress: () => setAdding(''), phone: { in: 'new', name: 'Tool', icon: ['build', 'wrench'] } }}
      links={all.length ? find.links : undefined}
      empty={
        all.length
          ? undefined
          : {
              text: 'Apps, web pages and commands you use, each with what it is for.',
              action: { label: 'Add a tool', onPress: () => setAdding('') },
            }
      }
      open={openId}
      detail={openId ? <ItemScreen key={openId} id={openId} onBack={() => onClose?.()} /> : undefined}
      list={
        <>
          {find.bar}
          {pinned.length > 0 && (
            <RowGroup title="Pinned" testID="pinned">
              {pinned.map(row)}
            </RowGroup>
          )}
          {shownCats.map((c) => {
            const list = tools.filter((x) => x.category === c);
            if (!list.length) return null;
            return (
              <RowGroup
                key={c}
                title={c}
                right={<TextButton label="New tool" accessibilityLabel={`Add to ${c}`} onPress={() => setAdding(c)} />}
                testID={`category-${c}`}
              >
                {list.map(row)}
              </RowGroup>
            );
          })}
          {unsorted.length > 0 && (
            <RowGroup title="To sort" right={<Count n={unsorted.length} />} testID="to-sort">
              {unsorted.map((x) => (
                <View key={x.id} style={styles.sort}>
                  {row(x)}
                  <View style={styles.wrap}>
                    {TOOL_CATEGORIES.map((c) => (
                      <Chip key={c} label={c} accessibilityLabel={c} selected={false} onPress={() => set(x, 'category', c)} />
                    ))}
                  </View>
                </View>
              ))}
            </RowGroup>
          )}
          {!tools.length && <Empty text="No tool matches." />}
        </>
      }
      overview={
        <>
          {sites.length > 0 && (
            <RowGroup title="Open a web page" testID="sites">
              {sites.map((x) => (
                <GodRow
                  key={x.id}
                  title={x.name}
                  line={x.host}
                  right={<TextButton label="Open ↗" accessibilityLabel={`Open ${x.name}`} onPress={() => void Linking.openURL(x.url!)} />}
                />
              ))}
            </RowGroup>
          )}
          {commands.length > 0 && (
            <RowGroup title="Copy a command" testID="commands">
              {commands.map((x) => (
                <GodRow
                  key={x.id}
                  title={x.name}
                  line={x.command}
                  right={
                    <TextButton
                      label={copied === x.id ? 'Copied' : 'Copy'}
                      accessibilityLabel={`Copy ${x.command}`}
                      onPress={() => copy(x)}
                    />
                  }
                />
              ))}
            </RowGroup>
          )}
        </>
      }
      sheet={
        adding !== null && (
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
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  badge: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  sort: { gap: 6, paddingBottom: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
