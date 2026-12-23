// /folder/<id>: one folder of Personal (docs/mockups/folders.png). A plain folder lists its notes (ordinary
// notes with `folder: <id>`); a private one shows only a lock and its count until Private is unlocked,
// then its decrypted notes under the "Private unlocked" banner. Tag chips filter the list (and tag a new
// note). The ⋯ holds Rename, Colour, Move earlier/later, Make private…/Make plain and Delete folder….
import { onBadge } from '../ui/readable';
import type { Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { parseNote } from '../model/note';
import type { FileRecord } from '../model/types';
import { useNotesService, useNotesStore, useSettings } from '../notes/NotesContext';
import { useNotes } from '../notes/useNotes';
import { PrivateBanner, PrivateGate } from '../private/PrivateGate';
import { folderNotesToPlain, makeFolderPrivate } from '../private/privateFolders';
import { usePrivateMirror, usePrivateNotes } from '../private/privateSession';
import { vaultKey } from '../private/vaultSession';
import { useSharedSettings } from '../settings/useSharedSettings';
import { confirmAction } from '../ui/confirm';
import { Button, Chip, PressScale, TextField } from '../ui/controls';
import { noteTitle } from '../ui/format';
import { GlassCard } from '../ui/glass';
import { PageHeader } from '../ui/PageHeader';
import { PAGE_MAX } from '../ui/pageWidth';
import { useTheme } from '../ui/useTheme';
import { ColorRow, useFolderCounts } from './FoldersCard';
import {
  folderOf,
  folderTags,
  moveFolder,
  removeFolder,
  renameFolder,
  setFolderColor,
  setFolderPrivate,
  setFolderTags,
  type PersonalFolder,
  type FolderArea,
  FOLDER_LIST,
} from './folders';
import { PageScroll } from '../ui/PageScroll';
import { rowPress } from '../ui/press';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const plural = (n: number) => `${n} note${n === 1 ? '' : 's'}`;
const dateOf = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

type Pending = 'private' | 'plain' | 'delete';
const NEEDS: Record<Pending, string> = {
  private: 'Unlock Private to make this folder private.',
  plain: 'Unlock Private to decrypt this folder’s notes.',
  delete: 'Unlock Private first: its notes are decrypted into Notes before the folder goes.',
};

export function FolderPage({
  id,
  onOpen,
  onGone,
  onPersonal,
  onArea,
}: {
  id: string;
  onOpen: (href: Href) => void;
  onGone: () => void;
  /** The Personal button: always to Personal, wherever the page was opened from (draft 3, 20 Dec). */
  onPersonal?: () => void;
  /** The area button (Personal or Work), to the area the folder belongs to (21 Dec). */
  onArea?: (area: FolderArea) => void;
}) {
  const t = useTheme();
  const shared = useSharedSettings();
  const area: FolderArea = folderOf(shared.workFolders, id) ? 'work' : 'personal';
  const key = FOLDER_LIST[area];
  const areaName = area === 'work' ? 'Work' : 'Personal';
  const list = shared[key];
  const folder = folderOf(list, id);
  const settings = useSettings();
  const store = useNotesStore();
  const service = useNotesService();
  const plainAll = useNotes('notes');
  const mirror = usePrivateMirror();
  const privateAll = usePrivateNotes();
  const counts = useFolderCounts();
  const [tag, setTag] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [coloring, setColoring] = useState(false);
  const [editingTags, setEditingTags] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [binned, setBinned] = useState(false);

  const isPrivate = folder?.private === true;
  const readable = useMemo(() => plainAll.filter((r) => parseNote(r.content).extra.folder === id), [plainAll, id]);
  // Changed on another device just before the folder became private: such a note comes back readable.
  const strays = isPrivate ? readable.length : 0;
  const open = mirror !== null;
  const source: FileRecord[] = isPrivate ? privateAll : plainAll;
  const notes = useMemo(
    () =>
      source
        .map((rec) => ({ rec, p: parseNote(rec.content) }))
        .filter(({ p }) => p.extra.folder === id && p.extra.archived !== true)
        .sort((a, b) => (b.p.updated ?? b.p.created ?? '').localeCompare(a.p.updated ?? a.p.created ?? '')),
    [source, id],
  );
  const tags = folder
    ? folderTags(
        folder,
        notes.map(({ p }) => p.tags),
      )
    : [];
  const shown = tag ? notes.filter(({ p }) => p.tags.includes(tag)) : notes;
  const count = counts[id] ?? 0;

  if (!folder) {
    return (
      <View style={styles.content}>
        <Text style={[t.type.body, { color: t.onWall2 }]}>This folder no longer exists.</Text>
      </View>
    );
  }

  const saveList = (change: (l: typeof list) => readonly PersonalFolder[]) => settings.update((now) => ({ [key]: [...change(now[key])] }));

  const run = async (what: Pending) => {
    const key = vaultKey();
    if (what !== 'delete' && !key) return setPending(what);
    if (what === 'delete' && isPrivate && count > 0 && !key) return setPending(what);
    setPending(null);
    setBusy(true);
    try {
      if (what === 'private') {
        const inOneDrive = readable.some((r) => r.driveItemId !== null);
        await makeFolderPrivate(store, service, key!, id);
        setBinned(inOneDrive);
        await saveList((l) => setFolderPrivate(l, id, true));
      } else if (what === 'plain') {
        await folderNotesToPlain(store, service, key!, id, true);
        await saveList((l) => setFolderPrivate(l, id, false));
      } else {
        if (isPrivate) {
          if (count > 0) await folderNotesToPlain(store, service, key!, id, false);
        } else {
          for (const { rec } of notes) await service.setFields(rec.localId, { folder: null });
        }
        await saveList((l) => removeFolder(l, id));
        onGone();
      }
    } finally {
      setBusy(false);
    }
  };

  const ask = (what: Pending) => {
    const n = plural(count);
    if (what === 'private')
      confirmAction(
        `Make "${folder.name}" private?`,
        `Its ${n} get encrypted with your Private password. They leave search, tags and links from other notes. The readable copies go to OneDrive’s recycle bin: empty it there to be rid of them.`,
        'Make private',
        () => void run('private'),
      );
    else if (what === 'plain')
      confirmAction(
        `Make "${folder.name}" plain?`,
        `Its ${n} are decrypted and come back into search, tags and links.`,
        'Make plain',
        () => void run('plain'),
      );
    else
      confirmAction(
        `Delete folder "${folder.name}"?`,
        count ? `Its ${n} stay, in Notes${isPrivate ? ', decrypted' : ''}.` : 'It has no notes.',
        'Delete folder',
        () => void run('delete'),
      );
  };

  const newNote = async () => {
    const extra = { folder: id };
    if (isPrivate) {
      if (!mirror) return;
      const rec = await mirror.service.createNote(extra);
      if (tag) await mirror.service.setTags(rec.localId, [tag]);
      onOpen(`/private/${rec.localId}` as Href);
    } else {
      const rec = await service.createNote(extra);
      if (tag) await service.setTags(rec.localId, [tag]);
      onOpen(`/note/${rec.localId}` as Href);
    }
  };

  const first = list[0]?.id === id;
  const last = list[list.length - 1]?.id === id;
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
  const finishRename = () => {
    if (renaming !== null && renaming.trim() && renaming.trim() !== folder.name) void saveList((l) => renameFolder(l, id, renaming));
    setRenaming(null);
  };
  const canWrite = !isPrivate || open;
  // A new folder (no notes yet) opens on its welcome card (draft 2A): one first step.
  const empty = canWrite && notes.length === 0 && !tag;
  const finishTags = () => {
    if (editingTags !== null) void saveList((l) => setFolderTags(l, id, editingTags.split(/[\s,]+/)));
    setEditingTags(null);
  };

  return (
    <PageScroll contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <PageHeader
        title={folder.name}
        facts={[{ text: isPrivate && !open ? `${plural(count)}, locked` : plural(count) }]}
        action={canWrite && !empty ? { label: 'New note', onPress: () => void newNote() } : undefined}
        links={[
          // On the phone the "+" writes into this folder; a locked one offers no note at all, or it would be readable.
          {
            label: 'Note',
            onPress: () => void newNote(),
            off: !canWrite,
            phoneOnly: true,
            phone: { in: 'new', name: 'Note', icon: ['description', 'doc.text'] },
          },
          {
            label: areaName,
            phone: { in: 'none' },
            onPress: () => (onArea ? onArea(area) : area === 'personal' && onPersonal ? onPersonal() : onOpen(`/${area}` as Href)),
          },
        ]}
      />

      <View style={[styles.row, { gap: 8, flexWrap: 'wrap' }]}>
        <View style={[styles.dot, { backgroundColor: folder.color }]} />
        <Text style={[t.type.small, { color: t.onWall2, flex: 1 }]}>{isPrivate ? 'Private folder' : `Folder in ${areaName}`}</Text>
        <PressScale
          accessibilityRole="button"
          accessibilityLabel={`Options for ${folder.name}`}
          onPress={() => setMenu(!menu)}
          hitSlop={8}
          style={styles.icon}
        >
          <Text style={{ color: t.onWall2, fontSize: 20, lineHeight: 22 }}>⋯</Text>
        </PressScale>
      </View>

      {menu && (
        <View accessibilityRole="menu" style={[styles.menu, { backgroundColor: t.paper, borderColor: t.line }]}>
          {item('Rename', () => setRenaming(folder.name))}
          {item('Colour', () => setColoring(true))}
          {item('Tags…', () => setEditingTags(tags.join(' ')))}
          {item('Move earlier', () => void saveList((l) => moveFolder(l, id, -1)), { disabled: first })}
          {item('Move later', () => void saveList((l) => moveFolder(l, id, 1)), { disabled: last })}
          {isPrivate ? item('Make plain…', () => ask('plain')) : item('Make private…', () => ask('private'))}
          {item('Delete folder…', () => ask('delete'), { danger: true })}
        </View>
      )}
      {renaming !== null && (
        <TextField
          value={renaming}
          onChangeText={setRenaming}
          onSubmitEditing={finishRename}
          onBlur={finishRename}
          autoFocus
          accessibilityLabel={`New name for ${folder.name}`}
        />
      )}
      {coloring && (
        <GlassCard style={{ gap: 10 }}>
          <ColorRow
            value={folder.color}
            onChange={(c) => {
              setColoring(false);
              void saveList((l) => setFolderColor(l, id, c));
            }}
          />
        </GlassCard>
      )}
      {editingTags !== null && (
        <TextField
          value={editingTags}
          onChangeText={setEditingTags}
          onSubmitEditing={finishTags}
          onBlur={finishTags}
          autoFocus
          autoCapitalize="none"
          placeholder="Tags, separated by spaces"
          accessibilityLabel="Tags, separated by spaces"
        />
      )}
      {busy && <Text style={[t.type.body, { color: t.onWall2 }]}>Working…</Text>}

      {strays > 0 && !busy && (
        <GlassCard style={{ gap: 10 }}>
          <Text accessibilityRole="alert" style={[t.type.body, { color: t.ink }]}>
            {`${plural(strays)} here ${strays === 1 ? 'is' : 'are'} not encrypted: changed on another device while the folder became private.`}
          </Text>
          <Button
            label={strays === 1 ? 'Encrypt it' : 'Encrypt them'}
            onPress={() => void run('private')}
            style={{ alignSelf: 'flex-start' }}
          />
        </GlassCard>
      )}
      {binned && (
        <GlassCard style={{ gap: 10 }}>
          <Text accessibilityRole="alert" style={[t.type.body, { color: t.ink }]}>
            Encrypted. The old readable copies are still in OneDrive’s recycle bin, for about 30 days. To be rid of them now, open OneDrive
            once this device has synced, choose Recycle bin, and empty it.
          </Text>
          <View style={[styles.row, { gap: 8, flexWrap: 'wrap' }]}>
            <Button label="Open OneDrive" onPress={() => void Linking.openURL('https://onedrive.live.com/')} />
            <Button label="Done" variant="secondary" onPress={() => setBinned(false)} />
          </View>
        </GlassCard>
      )}

      {pending && !open && (
        <GlassCard style={{ gap: 12 }}>
          <Text style={[t.type.body, { color: t.ink }]}>{NEEDS[pending]}</Text>
          <PrivateGate onOpened={() => void run(pending)} />
          <Button label="Cancel" variant="secondary" onPress={() => setPending(null)} style={{ alignSelf: 'flex-start' }} />
        </GlassCard>
      )}

      {isPrivate && !open && !pending && (
        <GlassCard style={{ gap: 14 }} testID="folder-locked">
          <View style={[styles.row, { gap: 12 }]}>
            <View style={[styles.lock, { backgroundColor: folder.color }]}>
              <SymbolView name={{ ios: 'lock.fill', android: 'lock', web: 'lock' } as never} size={22} tintColor={onBadge(folder.color)} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>
                {count ? `${plural(count)}, locked` : `${folder.name} is private`}
              </Text>
              <Text style={[t.type.small, { color: t.mute }]}>
                {count
                  ? 'Titles stay hidden until you unlock.'
                  : 'Unlock to write its first note. One password opens every private folder.'}
              </Text>
            </View>
          </View>
          <PrivateGate />
        </GlassCard>
      )}

      {isPrivate && open && <PrivateBanner />}

      {canWrite && tags.length > 0 && (
        <View style={[styles.row, { gap: 6, flexWrap: 'wrap' }]} accessibilityLabel="Tags in this folder">
          {tags.map((x) => (
            <Chip
              key={x}
              label={`#${x}`}
              selected={tag === x}
              accessibilityLabel={`Only #${x}`}
              onPress={() => setTag(tag === x ? null : x)}
            />
          ))}
        </View>
      )}

      {empty && (
        <GlassCard style={styles.welcome} testID="folder-welcome">
          <View style={[styles.lock, { backgroundColor: folder.color }]}>
            <SymbolView
              name={
                (isPrivate
                  ? { ios: 'lock.open.fill', android: 'lock_open', web: 'lock_open' }
                  : { ios: 'folder.fill', android: 'folder', web: 'folder' }) as never
              }
              size={22}
              tintColor={onBadge(folder.color)}
            />
          </View>
          <Text style={[t.type.body, { color: t.ink, fontWeight: '700', textAlign: 'center' }]}>{`${folder.name} is empty`}</Text>
          <Text style={[t.type.small, { color: t.mute, textAlign: 'center' }]}>Write the first note, or set the folder up first.</Text>
          <Button label="+ Write the first note" onPress={() => void newNote()} />
          <View style={[styles.row, { gap: 6, flexWrap: 'wrap', justifyContent: 'center' }]}>
            <Chip label="+ Tags for this folder" accessibilityLabel="Tags for this folder" onPress={() => setEditingTags(tags.join(' '))} />
            <Chip label="Colour" onPress={() => setColoring(true)} />
            {!isPrivate && <Chip label="Make private…" onPress={() => ask('private')} />}
          </View>
        </GlassCard>
      )}

      {canWrite && !empty && (
        <GlassCard style={{ gap: 2 }} testID="folder-notes">
          {shown.length === 0 && (
            <Text style={[t.type.body, { color: t.mute, paddingVertical: 6 }]}>
              {tag ? `No notes with #${tag} yet. + New note starts one with it.` : 'No notes yet. + New note writes the first.'}
            </Text>
          )}
          {shown.map(({ rec, p }, i) => (
            <Pressable
              key={rec.localId}
              accessibilityRole="link"
              accessibilityLabel={noteTitle(rec)}
              onPress={() => onOpen((isPrivate ? `/private/${rec.localId}` : `/note/${rec.localId}`) as Href)}
              style={({ pressed }) => [
                styles.note,
                i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line },
                rowPress(pressed),
              ]}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>
                  {noteTitle(rec)}
                </Text>
                {isPrivate && mirror?.isConflictCopy(rec.localId) && (
                  <Text style={[t.type.small, { color: t.danger }]}>
                    Second version, changed on two devices. Delete the one you don’t need.
                  </Text>
                )}
                {p.tags.length > 0 && (
                  <Text numberOfLines={1} style={[t.type.small, { color: t.mute }]}>
                    {p.tags.map((x) => `#${x}`).join(' ')}
                  </Text>
                )}
              </View>
              <Text style={[t.type.small, { color: t.mute }]}>{dateOf(p.updated ?? p.created ?? '')}</Text>
            </Pressable>
          ))}
        </GlassCard>
      )}
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  dot: { width: 12, height: 12, borderRadius: 6 },
  icon: { minWidth: 32, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  lock: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, minHeight: 44 },
  welcome: { alignItems: 'center', gap: 10, paddingVertical: 22 },
  menu: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 4, alignSelf: 'flex-end', minWidth: 220 },
  menuItem: { paddingVertical: 9, paddingHorizontal: 10, borderRadius: 8 },
});
