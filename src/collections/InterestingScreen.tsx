// Interesting (Apple redesign, 24 Dec 2026): free notes with a group, tags and perhaps a cover, newest first. Search (also
// #tag) and the groups narrow the list; on a wide PC window the open note stands beside it.
import { useState } from 'react';
import { useRecords } from '../records/useRecords';
import { EmptyDetail } from '../ui/EmptyDetail';
import { ListPage } from '../ui/ListPage';
import { NavRow, RowGroup } from '../ui/Rows';
import { useFind } from '../ui/useFind';
import { Chip } from '../ui/controls';
import { Empty, NewSheet } from '../god/godUi';
import { COLLECTION_FOLDERS, capital, noteMatches, plural, shortDate, toInteresting } from './collectionsModel';
import { Thumb, itemHref, newestFirst, useCollection, type CollectionPageProps } from './collectionsUi';
import { ItemScreen } from './ItemScreen';

export function InterestingScreen({ onOpen, open: openId, onClose }: CollectionPageProps) {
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

  const find = useFind({
    search: { label: 'Search notes', placeholder: 'Search, or #tag', value: query, onChange: setQuery },
    filters: groups.length ? (
      <>
        {groups.map((g) => {
          const on = group?.toLowerCase() === g.name.toLowerCase();
          return (
            <Chip
              key={g.name}
              label={`${capital(g.name)} ${g.n}`}
              accessibilityLabel={`${capital(g.name)}, ${plural(g.n, 'note')}`}
              selected={on}
              onPress={() => setGroup(on ? null : g.name)}
            />
          );
        })}
      </>
    ) : undefined,
    chosen: group ?? '',
  });

  return (
    <ListPage
      picture="INTERESTING.webp"
      title="Interesting"
      sub={groups.length ? `${plural(all.length, 'note')} in ${plural(groups.length, 'group')}` : plural(all.length, 'note')}
      action={{ label: 'New item', onPress: () => setAdding(true), phone: { in: 'new', name: 'Item', icon: ['star', 'sparkles'] } }}
      links={all.length ? find.links : undefined}
      empty={
        all.length
          ? undefined
          : {
              text: 'Things worth knowing, short notes with a group and tags.',
              action: { label: 'New item', onPress: () => setAdding(true) },
            }
      }
      open={openId}
      detail={
        openId ? (
          <ItemScreen key={openId} id={openId} onBack={() => onClose?.()} />
        ) : all.length ? (
          <EmptyDetail text="Choose a note from the list." />
        ) : undefined
      }
      list={
        <>
          {find.bar}
          <RowGroup testID="notes">
            {notes.map((n) => (
              <NavRow
                key={n.id}
                id={n.id}
                title={n.name}
                sub={
                  [n.group && capital(n.group), shortDate(n.created), n.tags.map((x) => `#${x}`).join(' ')].filter(Boolean).join(', ') ||
                  undefined
                }
                left={n.cover ? <Thumb title={n.name} url={n.cover} /> : undefined}
                onPress={() => onOpen(itemHref(n.id))}
              />
            ))}
            {!notes.length && <Empty text="No note matches." />}
          </RowGroup>
        </>
      }
      sheet={
        adding && (
          <NewSheet
            title="New note"
            fields={[
              { key: 'name', label: 'Title', required: true },
              ...(group ? [] : [{ key: 'group', label: 'Group', placeholder: 'Optional, e.g. Science' }]),
            ]}
            onCreate={(v) => void create(v)}
            onClose={() => setAdding(false)}
          />
        )
      }
    />
  );
}
