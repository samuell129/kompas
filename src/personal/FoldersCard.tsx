// The Folders block on Personal (owner 20 Dec 2026, docs/mockups/folders.png, 1A): your folders as tiles,
// each with its colour and note count; a private one shows a lock and only its count. + New folder asks
// for a name, a colour and whether it is private.
import { onBadge } from '../ui/readable';
import type { Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { Modal } from '../ui/Modal';
import { useWindowSize } from '../ui/useWindowSize';
import { Pressable } from '../ui/Pressable';
import { parseNote } from '../model/note';
import { useSettings } from '../notes/NotesContext';
import { useNotes } from '../notes/useNotes';
import { privateCounts } from '../private/privateFolders';
import { usePrivateFiles, usePrivateMirror } from '../private/privateSession';
import { useSharedSettings } from '../settings/useSharedSettings';
import { Card } from '../ui/Card';
import { Button, PressScale, TextField } from '../ui/controls';
import { SIDEBAR_MIN_WIDTH } from '../ui/GlassTabBar';
import { OnCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { FOLDER_COLORS, FOLDER_LIST, addFolder, type FolderArea, type PersonalFolder } from './folders';
import { useGrowIn } from '../ui/motion';
import { SECTION_HEADING } from '../ui/heading';
import { useReturnFocus } from '../ui/useReturnFocus';

const plural = (n: number) => `${n} note${n === 1 ? '' : 's'}`;
/** The folded block's one line: "6 folders, 3 private". */
const summary = (l: PersonalFolder[]) => {
  const p = l.filter((f) => f.private).length;
  return `${l.length} folder${l.length === 1 ? '' : 's'}${p ? `, ${p} private` : ''}`;
};

/** Notes per folder: plain ones from their header, private ones from the scrambled files' plain folder. */
export function useFolderCounts(): Record<string, number> {
  const notes = useNotes('notes');
  const files = usePrivateFiles();
  return useMemo(() => {
    const out = privateCounts(files);
    for (const r of notes) {
      const f = parseNote(r.content).extra.folder;
      if (typeof f === 'string') out[f] = (out[f] ?? 0) + 1;
    }
    return out;
  }, [notes, files]);
}

export function FoldersCard({ onOpen, area = 'personal' }: { onOpen: (href: Href) => void; area?: FolderArea }) {
  const t = useTheme();
  const { width } = useWindowSize();
  const key = FOLDER_LIST[area];
  const folders = useSharedSettings()[key];
  const settings = useSettings();
  const counts = useFolderCounts();
  const open = usePrivateMirror() !== null;
  const [adding, setAdding] = useState(false);

  return (
    <Card
      title="Folders"
      foldKey={`${area}.folders`}
      testID={`${area}-folders`}
      foldAnyWidth
      foldedRight={<Text style={[t.type.small, { color: t.mute }]}>{summary(folders)}</Text>}
      right={
        <Pressable accessibilityRole="button" accessibilityLabel="New folder" onPress={() => setAdding(true)} hitSlop={8}>
          <Text style={[t.type.body, { color: t.link, fontWeight: '600' }]}>+ Folder</Text>
        </Pressable>
      }
    >
      {folders.length === 0 ? (
        <Text style={[t.type.body, { color: t.mute }]}>No folders yet. + New folder makes one; any can be private.</Text>
      ) : (
        <View style={styles.grid}>
          {folders.map((f) => (
            <FolderTile key={f.id} folder={f} count={counts[f.id] ?? 0} unlocked={open} onPress={() => onOpen(`/folder/${f.id}` as Href)} />
          ))}
        </View>
      )}
      {adding && (
        <NewFolderSheet
          bottom={width < SIDEBAR_MIN_WIDTH}
          onCancel={() => setAdding(false)}
          onAdd={async (name, color, isPrivate) => {
            setAdding(false);
            await settings.update((now) => ({ [key]: addFolder(now[key], name, color, isPrivate, area === 'work' ? 'work-' : '') }));
          }}
        />
      )}
    </Card>
  );
}

function FolderTile({
  folder,
  count,
  unlocked,
  onPress,
}: {
  folder: PersonalFolder;
  count: number;
  unlocked: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  const icon = folder.private
    ? unlocked
      ? { ios: 'lock.open.fill', android: 'lock_open', web: 'lock_open' }
      : { ios: 'lock.fill', android: 'lock', web: 'lock' }
    : { ios: 'folder.fill', android: 'folder', web: 'folder' };
  const sub = folder.private && !unlocked ? `${plural(count)}, locked` : plural(count);
  // The grid sizes the cell; PressScale's own style sits inside its Pressable.
  return (
    <View style={styles.cell}>
      <PressScale
        accessibilityRole="link"
        accessibilityLabel={`${folder.name}${folder.private ? ', private' : ''}, ${sub}`}
        onPress={onPress}
        style={[styles.tile, { borderColor: t.line, backgroundColor: t.glass2 }]}
      >
        <View style={[styles.badge, { backgroundColor: folder.color }]}>
          <SymbolView name={icon as never} size={18} tintColor={onBadge(folder.color)} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>
            {folder.name}
          </Text>
          <Text numberOfLines={1} style={[t.type.small, { color: t.mute }]}>
            {sub}
          </Text>
        </View>
      </PressScale>
    </View>
  );
}

/** Colour choices as round swatches; the chosen one has a ring. */
export function ColorRow({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const t = useTheme();
  // The last swatch is your own colour, typed as hex (owner, 21 Dec).
  const custom = !FOLDER_COLORS.some((c) => c.toLowerCase() === value.toLowerCase());
  const [typing, setTyping] = useState(false);
  const [hex, setHex] = useState(custom ? value.replace('#', '') : '');
  return (
    <View style={{ gap: 8 }}>
      <View style={[styles.row, { gap: 8, flexWrap: 'wrap' }]} accessibilityRole="radiogroup" accessibilityLabel="Colour">
        {FOLDER_COLORS.map((c, i) => (
          <Pressable
            key={c}
            accessibilityRole="radio"
            accessibilityLabel={`Colour ${i + 1}`}
            accessibilityState={{ checked: c === value }}
            onPress={() => onChange(c)}
            style={[styles.swatchRing, { borderColor: c === value ? t.ink : 'transparent' }]}
          >
            <View style={[styles.swatch, { backgroundColor: c }]} />
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="radio"
          accessibilityLabel="Custom colour"
          accessibilityState={{ checked: custom }}
          onPress={() => setTyping(!typing)}
          style={[styles.swatchRing, { borderColor: custom ? t.ink : 'transparent' }]}
        >
          <View
            style={[
              styles.swatch,
              custom
                ? { backgroundColor: value }
                : { borderWidth: 1.5, borderStyle: 'dashed', borderColor: t.mute, alignItems: 'center', justifyContent: 'center' },
            ]}
          >
            {!custom && <Text style={{ color: t.mute, fontSize: 15, lineHeight: 17, fontWeight: '600' }}>+</Text>}
          </View>
        </Pressable>
      </View>
      {typing && (
        <TextField
          accessibilityLabel="Hex colour"
          placeholder="Hex colour, e.g. 3A7BD5"
          autoCapitalize="characters"
          autoFocus
          value={hex}
          onChangeText={(x) => {
            const clean = x.replace(/[^0-9a-f]/gi, '').slice(0, 6);
            setHex(clean);
            if (clean.length === 6) onChange(`#${clean.toUpperCase()}`);
          }}
          containerStyle={{ maxWidth: 220 }}
        />
      )}
    </View>
  );
}

function NewFolderSheet({
  bottom,
  onCancel,
  onAdd,
}: {
  bottom: boolean;
  onCancel: () => void;
  onAdd: (name: string, color: string, isPrivate: boolean) => void;
}) {
  const t = useTheme();
  useReturnFocus();
  const grow = useGrowIn();
  const [name, setName] = useState('');
  const [color, setColor] = useState(FOLDER_COLORS[0]);
  const [isPrivate, setPrivate] = useState(false);
  const add = () => {
    if (name.trim()) onAdd(name, color, isPrivate);
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable accessibilityLabel="Close" onPress={onCancel} style={[styles.scrim, bottom ? styles.atBottom : styles.atCenter]}>
        <Pressable
          onPress={() => undefined}
          style={[styles.sheet, grow, bottom ? styles.sheetBottom : styles.sheetCenter, { backgroundColor: t.paper }]}
        >
          <OnCard>
            <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
              New folder
            </Text>
            <TextField
              value={name}
              onChangeText={setName}
              onSubmitEditing={add}
              autoFocus
              placeholder="Name"
              accessibilityLabel="Folder name"
            />
            <ColorRow value={color} onChange={setColor} />
            <View style={[styles.row, { gap: 10 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[t.type.body, { color: t.ink }]}>Private</Text>
                <Text style={[t.type.small, { color: t.mute }]}>Its notes are encrypted and open with your Private password.</Text>
              </View>
              <Switch accessibilityLabel="Private" value={isPrivate} onValueChange={setPrivate} />
            </View>
            <View style={[styles.row, { justifyContent: 'flex-end', gap: 8 }]}>
              <Button label="Cancel" variant="secondary" onPress={onCancel} />
              <Button label="Create" onPress={add} disabled={!name.trim()} />
            </View>
          </OnCard>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { flexGrow: 1, flexBasis: 170, minWidth: 0 },
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 56,
  },
  badge: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  swatchRing: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 24, height: 24, borderRadius: 12 },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  atBottom: { justifyContent: 'flex-end' },
  atCenter: { justifyContent: 'center', alignItems: 'center' },
  sheet: { padding: 18, gap: 12 },
  sheetBottom: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 34 },
  sheetCenter: { width: 420, maxWidth: '92%', borderRadius: 20 },
});
