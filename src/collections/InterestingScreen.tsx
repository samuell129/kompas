// Interesting (owner approved the draft's proposal, stage7-travel-tools.png): free notes with a cover,
// tags and an optional group. Search (also #tag), group tiles that filter, and all notes newest first.
import type { Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useWindowSize } from '../ui/useWindowSize';
import { Pressable } from '../ui/Pressable';
import { useRecords } from '../records/useRecords';
import { Card } from '../ui/Card';
import { CardGrid, Span } from '../ui/CardGrid';
import { TextField } from '../ui/controls';
import { useTheme } from '../ui/useTheme';
import { Count, Empty, NewSheet } from '../god/godUi';
import { COLLECTION_FOLDERS, capital, noteMatches, plural, shortDate, toInteresting } from './collectionsModel';
import { Cover, Hub, itemHref, newestFirst, useCollection } from './collectionsUi';
import { shrink } from '../ui/press';

export function InterestingScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useTheme();
  const phone = useWindowSize().width < 600; // a card alone in its row is as wide as the row
  const records = useRecords();
  const all = useCollection(COLLECTION_FOLDERS.interesting, toInteresting);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const groups = [...new Map(all.filter((n) => n.group).map((n) => [n.group!.toLowerCase(), n.group!])).values()]
    .map((g) => ({ name: g, n: all.filter((x) => x.group?.toLowerCase() === g.toLowerCase()).length }))
    .sort((a, b) => a.name.localeCompare(b.name, 'cs'));
  const notes = all.filter((n) => noteMatches(n, query) && (!group || n.group?.toLowerCase() === group.toLowerCase())).sort(newestFirst);

  const create = async (v: Record<string, string>) => {
    setAdding(false);
    const g = (v.group || group || '').trim() || undefined;
    const id = await records.create(COLLECTION_FOLDERS.interesting, 'note', v.name, { name: v.name, group: g }, '');
    onOpen(itemHref(id));
  };

  return (
    <Hub
      picture="INTERESTING.webp"
      title="Interesting"
      sub={`${plural(all.length, 'note')}, ${plural(groups.length, 'group')}`}
      action={{ label: 'New item', onPress: () => setAdding(true), phone: { in: 'new', name: 'Item', icon: ['star', 'sparkles'] } }}
    >
      <TextField accessibilityLabel="Search notes" placeholder="Search, or #tag" value={query} onChangeText={setQuery} />
      <CardGrid>
        {groups.length > 0 && (
          <Span s={12}>
            <Card title="Groups" right={<Count n={groups.length} />}>
              <View style={[styles.groups, { gap: 10 }]}>
                {groups.map((g) => {
                  const on = group?.toLowerCase() === g.name.toLowerCase();
                  return (
                    <Pressable
                      key={g.name}
                      accessibilityRole="button"
                      accessibilityLabel={`${capital(g.name)}, ${plural(g.n, 'note')}`}
                      accessibilityState={{ selected: on }}
                      onPress={() => setGroup(on ? null : g.name)}
                      style={({ pressed }) => [
                        styles.group,
                        phone && { maxWidth: '100%' },
                        { backgroundColor: on ? t.fill : t.glass2, borderColor: t.line },
                        shrink(pressed),
                      ]}
                    >
                      <Text numberOfLines={1} style={[t.type.body, { color: on ? t.onFill : t.ink, fontWeight: '600' }]}>
                        {capital(g.name)}
                      </Text>
                      <Text style={[t.type.small, { color: on ? t.onFill : t.mute }]}>{plural(g.n, 'note')}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>
          </Span>
        )}
        <Span s={12}>
          <Card title={group ? capital(group) : 'All notes'} right={<Count n={notes.length} />}>
            <View testID="notes" style={[styles.grid, { gap: 12 }]}>
              {notes.map((n) => (
                <Pressable
                  key={n.id}
                  accessibilityRole="link"
                  accessibilityLabel={n.name}
                  onPress={() => onOpen(itemHref(n.id))}
                  style={({ pressed }) => [
                    styles.note,
                    phone && { maxWidth: '100%' },
                    { backgroundColor: t.glass2, borderColor: t.line },
                    shrink(pressed),
                  ]}
                >
                  <Cover title={n.name} url={n.cover} ratio={16 / 9} radius={0} />
                  <View style={{ padding: 9, gap: 2 }}>
                    <Text numberOfLines={2} style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>
                      {n.name}
                    </Text>
                    {n.tags.length > 0 && (
                      <Text numberOfLines={1} style={[t.type.small, { color: t.link }]}>
                        {n.tags.map((x) => `#${x}`).join(' ')}
                      </Text>
                    )}
                    <Text style={[t.type.small, { color: t.mute }]}>
                      {[n.group && capital(n.group), shortDate(n.created)].filter(Boolean).join(', ')}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
            {!notes.length && <Empty text={all.length ? 'No note matches.' : 'No notes yet. Use + New.'} />}
          </Card>
        </Span>
      </CardGrid>
      {adding && (
        <NewSheet
          title="New note"
          fields={[
            { key: 'name', label: 'Title', required: true },
            ...(group ? [] : [{ key: 'group', label: 'Group', placeholder: 'Optional, e.g. Science' }]),
          ]}
          onCreate={(v) => void create(v)}
          onClose={() => setAdding(false)}
        />
      )}
    </Hub>
  );
}

const styles = StyleSheet.create({
  groups: { flexDirection: 'row', flexWrap: 'wrap' },
  group: { width: 140, flexGrow: 1, maxWidth: 220, borderRadius: 12, padding: 10, borderWidth: StyleSheet.hairlineWidth },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  note: { width: 200, flexGrow: 1, maxWidth: 280, borderRadius: 14, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
});
