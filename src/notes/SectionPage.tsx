// A Health & Fitness section's page (plan 2026-12-16-health-sections; drafts docs/mockups/health-section.png
// and section-*.png): your own sections as cards, each with its 3 newest notes, "Not in a section" last,
// and one search over every note here (titles and text). Add section, and each card's ⋯ (Rename, Move
// up, Move down, Delete) change the list in the synced settings; deleting keeps the notes.
import { PageHeader } from '../ui/PageHeader';
import type { Href } from 'expo-router';
import { useContext, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Modal } from '../ui/Modal';
import { useWindowSize } from '../ui/useWindowSize';
import { Pressable } from '../ui/Pressable';
import { healthSection } from '../fitness/healthSections';
import { RoutinesRow } from '../fitness/RoutinesRow';
import { parseNote } from '../model/note';
import type { FileRecord } from '../model/types';
import { useSharedSettings } from '../settings/useSharedSettings';
import { CardGrid, Span } from '../ui/CardGrid';
import { confirmAction } from '../ui/confirm';
import { Button, PressScale, TextField } from '../ui/controls';
import { noteTitle } from '../ui/format';
import { GlassCard, OnCard } from '../ui/glass';
import { SIDEBAR_MIN_WIDTH } from '../ui/GlassTabBar';
import { PAGE_MAX } from '../ui/pageWidth';
import { useTheme } from '../ui/useTheme';
import { useNotesService, useSettings } from './NotesContext';
import { addGroup, deleteGroup, groupKey, groupsOf, moveGroup, newGroupId, renameGroup, type NoteGroups } from './noteGroups';
import { highlight, matchNote } from './noteSearch';
import { searchParts } from './noteTags';
import { useNotes } from './useNotes';
import { PageScroll } from '../ui/PageScroll';
import { rowPress } from '../ui/press';
import { useGrowIn } from '../ui/motion';
import { SECTION_HEADING } from '../ui/heading';
import { useReturnFocus } from '../ui/useReturnFocus';
import { usePhoneTop } from '../ui/phoneTop';
import { OnSheetContext } from '../ui/appearance';
import { Grip, ReorderGroup, ReorderRow } from '../ui/Reorder';

const COLLECTION = 'health';
const SHOWN = 3;
const UNSORTED = '';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

function dateOf(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

type Row = { rec: FileRecord; title: string; snippet: string; when: string; at: string };

export function SectionPage({ section, onOpen }: { section: string; onOpen: (href: Href) => void }) {
  const t = useTheme();
  const phone = usePhoneTop() !== null;
  const { width } = useWindowSize();
  const service = useNotesService();
  const settingsService = useSettings();
  const settings = useSharedSettings();
  const all = useNotes('notes');
  const info = healthSection(section);
  const key = groupKey(COLLECTION, section);
  const groups = groupsOf(settings, key);
  const [query, setQuery] = useState('');
  const [focus, setFocus] = useState<string | null>(null); // a card opened whole by "N more"
  const [adding, setAdding] = useState(false);
  const searching = query.trim() !== '';

  const mine = useMemo(
    () =>
      all.filter((r) => {
        const x = parseNote(r.content).extra;
        return x.collection === COLLECTION && x.section === section;
      }),
    [all, section],
  );

  // Each note's row (only the matching ones while searching), newest first, by section id.
  const byGroup = (() => {
    const ids = new Set(groups.map((g) => g.id));
    const map = new Map<string, Row[]>();
    // #words pick notes by tag; the other words search titles and text.
    const parts = searchParts(query);
    for (const rec of mine) {
      const p = parseNote(rec.content);
      if (!parts.tags.every((x) => p.tags.includes(x))) continue;
      const title = noteTitle(rec);
      const m = matchNote(title, p.body, parts.text);
      if (!m) continue;
      const g = typeof p.extra.group === 'string' && ids.has(p.extra.group) ? p.extra.group : UNSORTED;
      const at = p.updated ?? p.created ?? '';
      map.set(g, [...(map.get(g) ?? []), { rec, title, snippet: m.snippet, when: dateOf(at), at }]);
    }
    for (const rows of map.values()) rows.sort((a, b) => b.at.localeCompare(a.at));
    return map;
  })();

  const matches = [...byGroup.values()].reduce((n, rows) => n + rows.length, 0);
  const save = (change: (g: NoteGroups) => NoteGroups) => settingsService.update((now) => ({ noteGroups: change(now.noteGroups) }));

  const newNote = async (group?: string) => {
    const rec = await service.createNote({ collection: COLLECTION, section, ...(group ? { group } : {}) });
    onOpen(`/note/${rec.localId}` as Href);
  };

  const remove = (id: string, name: string) => {
    const notes = byGroupAll(mine, id);
    confirmAction(
      `Delete "${name}"?`,
      notes.length ? `Its ${plural(notes.length, 'note')} stay, in "Not in a section".` : 'It has no notes.',
      'Delete',
      async () => {
        await save((g) => deleteGroup(g, key, id));
        for (const r of notes) await service.setFields(r.localId, { group: null });
        if (focus === id) setFocus(null);
      },
    );
  };

  const cards = [
    ...groups.map((g, i) => ({ id: g.id, name: g.name, first: i === 0, last: i === groups.length - 1 })),
    { id: UNSORTED, name: 'Not in a section', first: true, last: true },
  ].filter((c) => {
    if (focus !== null) return c.id === focus;
    const n = byGroup.get(c.id)?.length ?? 0;
    // Unsorted hides when empty; while searching, so does every section with no match.
    return c.id === UNSORTED || searching ? n > 0 : true;
  });

  const sub = searching
    ? `${plural(matches, 'note')} ${matches === 1 ? 'matches' : 'match'}`
    : `${plural(mine.length, 'note')}, ${plural(groups.length, 'section')}`;
  const label = info?.label ?? section;

  return (
    <PageScroll contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <PageHeader
        picture={info?.picture}
        title={label}
        facts={sub}
        links={[
          {
            label: 'New note',
            onPress: () => void newNote(focus || undefined),
            phone: { in: 'new', name: 'Note', icon: ['description', 'doc.text'] },
            phoneOnly: true,
          },
          { label: 'Add section', onPress: () => setAdding(true), phone: { in: 'menu', icon: ['add', 'plus'] }, phoneOnly: true },
        ]}
      />

      <View style={[styles.row, styles.wrap, { gap: 8 }]}>
        <View style={[styles.row, { flexGrow: 1, flexShrink: 1, flexBasis: 260, gap: 8 }]}>
          <TextField
            value={query}
            onChangeText={setQuery}
            placeholder={`Search all of ${label}…`}
            accessibilityLabel={`Search all of ${label}`}
            containerStyle={{ flex: 1 }}
          />
          {searching && (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')} hitSlop={8}>
              <Text style={{ color: t.mute, fontSize: 18 }}>✕</Text>
            </Pressable>
          )}
        </View>
        {!phone && (
          <>
            <Button label="New note" onPress={() => newNote(focus || undefined)} />
            <Button label="Add section" variant="secondary" onPress={() => setAdding(true)} />
          </>
        )}
      </View>

      {section === 'fitness' && !searching && focus === null && <RoutinesRow onOpen={onOpen} />}

      {focus !== null && (
        <Pressable accessibilityRole="button" onPress={() => setFocus(null)} style={{ alignSelf: 'flex-start' }}>
          <Text style={[t.type.body, { color: t.link, fontWeight: '600' }]}>‹ All sections</Text>
        </Pressable>
      )}

      {searching && matches === 0 ? (
        <Text style={[t.type.body, { color: t.onWall2 }]}>{`No notes in ${label} match.`}</Text>
      ) : (
        <ReorderGroup onMove={(id, by) => void save((g) => moveGroup(g, key, id, by))}>
          <CardGrid>
            {cards.map((c) => (
              <Span key={c.id || 'unsorted'} s={c.id === UNSORTED || focus !== null ? 12 : 6}>
                <GroupCard
                  id={c.id}
                  grip={c.id !== UNSORTED && !searching && focus === null && groups.length > 1}
                  name={c.name}
                  rows={byGroup.get(c.id) ?? []}
                  limit={searching || focus !== null ? Infinity : SHOWN}
                  query={query}
                  own={c.id !== UNSORTED && !searching}
                  first={c.first}
                  last={c.last}
                  onOpenNote={(id) => onOpen(`/note/${id}` as Href)}
                  onMore={() => setFocus(c.id)}
                  onAdd={() => newNote(c.id)}
                  onRename={(name) => save((g) => renameGroup(g, key, c.id, name))}
                  onMove={(by) => save((g) => moveGroup(g, key, c.id, by))}
                  onDelete={() => remove(c.id, c.name)}
                />
              </Span>
            ))}
          </CardGrid>
        </ReorderGroup>
      )}
      {!searching && groups.length === 0 && mine.length === 0 && (
        <Text style={[t.type.body, { color: t.onWall2 }]}>No notes yet. Add a section, then + to write in it.</Text>
      )}

      {adding && (
        <AddSection
          where={label}
          bottom={width < SIDEBAR_MIN_WIDTH}
          onCancel={() => setAdding(false)}
          onAdd={async (name) => {
            setAdding(false);
            await save((g) => addGroup(g, key, name, newGroupId()));
          }}
        />
      )}
    </PageScroll>
  );
}

/** Every note of the section in this group, matching or not (deleting a group clears them all). */
function byGroupAll(notes: FileRecord[], id: string): FileRecord[] {
  return notes.filter((r) => parseNote(r.content).extra.group === id);
}

function GroupCard(props: {
  id: string;
  /** It can be put elsewhere: there is another one, and all of them show. */
  grip: boolean;
  name: string;
  rows: Row[];
  limit: number;
  query: string;
  own: boolean;
  first: boolean;
  last: boolean;
  onOpenNote: (localId: string) => void;
  onMore: () => void;
  onAdd: () => void;
  onRename: (name: string) => void;
  onMove: (by: -1 | 1) => void;
  onDelete: () => void;
}) {
  const t = useTheme();
  const onSheet = useContext(OnSheetContext);
  const { name, rows, limit, query, own } = props;
  const [menu, setMenu] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const shown = rows.slice(0, limit);
  const more = rows.length - shown.length;
  const finishRename = () => {
    if (renaming !== null && renaming.trim() && renaming.trim() !== name) props.onRename(renaming);
    setRenaming(null);
  };
  const item = (label: string, onPress: () => void, opts: { disabled?: boolean; danger?: boolean } = {}) => (
    <Pressable
      key={label}
      accessibilityRole="menuitem"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!opts.disabled }}
      disabled={opts.disabled}
      onPress={() => {
        setMenu(false);
        onPress();
      }}
      style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: t.glass2 }, opts.disabled && { opacity: 0.4 }]}
    >
      <Text style={[t.type.body, { color: opts.danger ? t.danger : t.ink }]}>{label}</Text>
    </Pressable>
  );

  const card = (
    <GlassCard style={{ gap: 2, flex: 1 }} testID="section-card">
      <View style={[styles.row, { gap: 8, marginBottom: 4 }]}>
        {renaming !== null ? (
          <TextField
            value={renaming}
            onChangeText={setRenaming}
            onSubmitEditing={finishRename}
            onBlur={finishRename}
            autoFocus
            accessibilityLabel={`New name for ${name}`}
            containerStyle={{ flex: 1 }}
          />
        ) : (
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            style={[t.type.section, { color: own ? t.ink : t.mute, flex: 1, fontSize: 18 }]}
          >
            {name}
          </Text>
        )}
        <Text style={[t.type.small, { color: t.mute }]}>{rows.length}</Text>
        {own && (
          <>
            <PressScale
              accessibilityRole="button"
              accessibilityLabel={`New note in ${name}`}
              onPress={props.onAdd}
              hitSlop={8}
              style={styles.icon}
            >
              <Text style={{ color: t.link, fontSize: 22, lineHeight: 24 }}>+</Text>
            </PressScale>
            <PressScale
              accessibilityRole="button"
              accessibilityLabel={`Options for ${name}`}
              onPress={() => setMenu(!menu)}
              hitSlop={8}
              style={styles.icon}
            >
              <Text style={{ color: t.mute, fontSize: 18, lineHeight: 22 }}>⋯</Text>
            </PressScale>
            {props.grip && <Grip id={props.id} name={name} first={props.first} last={props.last} onTap={() => setMenu(!menu)} />}
          </>
        )}
      </View>
      {menu && (
        <View accessibilityRole="menu" style={[styles.menu, { backgroundColor: t.paper, borderColor: t.line }]}>
          {item('Rename', () => setRenaming(name))}
          {item('Move up', () => props.onMove(-1), { disabled: props.first })}
          {item('Move down', () => props.onMove(1), { disabled: props.last })}
          {item('Delete section…', props.onDelete, { danger: true })}
        </View>
      )}
      {shown.length === 0 && <Text style={[t.type.small, { color: t.mute, paddingVertical: 6 }]}>No notes yet. Tap + to write one.</Text>}
      {shown.map((r, i) => (
        <Pressable
          key={r.rec.localId}
          accessibilityRole="link"
          accessibilityLabel={r.title}
          onPress={() => props.onOpenNote(r.rec.localId)}
          style={({ pressed }) => [
            styles.note,
            i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line },
            rowPress(pressed),
          ]}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>
              {r.title}
            </Text>
            {r.snippet ? (
              <Text numberOfLines={1} style={[t.type.small, { color: t.mute }]}>
                {highlight(r.snippet, searchParts(query).text).map((p, j) =>
                  p.hit ? (
                    <Text key={j} style={{ backgroundColor: 'rgba(255, 214, 10, 0.55)', color: t.ink }}>
                      {p.text}
                    </Text>
                  ) : (
                    p.text
                  ),
                )}
              </Text>
            ) : null}
          </View>
          <Text style={[t.type.small, { color: t.mute }]}>{r.when}</Text>
        </Pressable>
      ))}
      {more > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${more} more in ${name}`}
          onPress={props.onMore}
          style={{ paddingTop: 6 }}
        >
          <Text style={[t.type.small, { color: t.link, fontWeight: '600' }]}>{`${more} more`}</Text>
        </Pressable>
      )}
    </GlassCard>
  );
  return props.grip ? (
    // On the PC's sheet it has no box of its own: lifted, it needs paper around its text.
    <ReorderRow id={props.id} paper={onSheet ? t.solidCard : undefined} radius={onSheet ? 14 : 22} style={{ flex: 1 }}>
      {card}
    </ReorderRow>
  ) : (
    card
  );
}

function AddSection({
  where,
  bottom,
  onCancel,
  onAdd,
}: {
  where: string;
  bottom: boolean;
  onCancel: () => void;
  onAdd: (name: string) => void;
}) {
  const t = useTheme();
  useReturnFocus();
  const grow = useGrowIn();
  const [name, setName] = useState('');
  const add = () => {
    if (name.trim()) onAdd(name);
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable accessibilityLabel="Close" onPress={onCancel} style={[styles.scrim, bottom ? styles.atBottom : styles.atCenter]}>
        <Pressable
          onPress={() => undefined}
          style={[styles.sheet, grow, bottom ? styles.sheetBottom : styles.sheetCenter, { backgroundColor: t.paper }]}
        >
          <OnCard>
            <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>{`New section in ${where}`}</Text>
            <TextField
              value={name}
              onChangeText={setName}
              onSubmitEditing={add}
              autoFocus
              placeholder="Name"
              accessibilityLabel="Section name"
            />
            <Text style={[t.type.small, { color: t.mute }]}>
              You can rename, reorder or delete it later from its ⋯. Deleting a section keeps its notes.
            </Text>
            <View style={[styles.row, { justifyContent: 'flex-end', gap: 8 }]}>
              <Button label="Cancel" variant="secondary" onPress={onCancel} />
              <Button label="Add" onPress={add} disabled={!name.trim()} />
            </View>
          </OnCard>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexWrap: 'wrap' },
  picture: { width: 60, height: 60, borderRadius: 15 },
  icon: { minWidth: 28, minHeight: 28, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, minHeight: 44 },
  menu: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 4, marginBottom: 6 },
  menuItem: { paddingVertical: 9, paddingHorizontal: 10, borderRadius: 8 },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  atBottom: { justifyContent: 'flex-end' },
  atCenter: { justifyContent: 'center', alignItems: 'center' },
  sheet: { padding: 18, gap: 12 },
  sheetBottom: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 34 },
  sheetCenter: { width: 420, maxWidth: '92%', borderRadius: 20 },
});
