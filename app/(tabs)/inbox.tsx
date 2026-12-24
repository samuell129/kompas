// Inbox (spec 8.6), in obsidian_glass's look: what was captured, newest first, to be made into a
// note, a task or a project's note, archived or deleted. Archive and Delete show Undo for 5 s; a delete
// happens only when that time is up, so Undo never has to restore a file. Make task opens the New task
// dialog filled from the idea and archives the idea once the task is created.
// Smart capture (Phase 4, C): an item shows what it reads as ("Sat 19 Dec, 10:00, Family", read from the
// day it was captured); Make event makes that event at once and archives the item (with Undo), and Make
// task opens filled with the day, time and area. The capture box can make them straight away too.
import { PageHeader } from '@/src/ui/PageHeader';
import { Pressable } from '@/src/ui/Pressable';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useRouter } from 'expo-router';
import { useNotes, useNotesService } from '@/src/notes/useNotes';
import { parseNote } from '@/src/model/note';
import type { FileRecord } from '@/src/model/types';
import { linkDomain } from '@/src/inbox/link';
import { timeAgo } from '@/src/ui/format';
import { useTheme } from '@/src/ui/useTheme';
import { ConflictBanner } from '@/src/ui/ConflictBanner';
import { useRefresh } from '@/src/ui/useRefresh';
import { TabScreen } from '@/src/ui/TabScreen';
import { GlassCard } from '@/src/ui/glass';
import { Button, Chip, TextField } from '@/src/ui/controls';
import { CaptureBox } from '@/src/ui/CaptureBox';
import { captureTask, readCapture, readingLabel } from '@/src/capture/read';
import { useMakeFromCapture } from '@/src/capture/useMakeFromCapture';
import { UndoToast } from '@/src/ui/UndoToast';
import { useNewTask } from '@/src/tasks/NewTask';
import { useRecordList, useRecords } from '@/src/records/useRecords';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '@/src/ui/PageScroll';
import { shrink } from '@/src/ui/press';
import { EmptyDetail } from '@/src/ui/EmptyDetail';
import { PhoneMenu, QuietButtons } from '@/src/ui/phoneTop';
import { NavRow, RowGroup } from '@/src/ui/Rows';
import { TextButton } from '@/src/ui/SectionTitle';
import { Split, useSplit } from '@/src/ui/Sheet';

interface Pending {
  key: number;
  /** 'task': the idea was archived because a task was made from it; Undo also removes the task.
   *  'made': an event or task made straight from the capture box; Undo takes it back. */
  kind: 'archive' | 'delete' | 'task' | 'made';
  localId: string;
  label: string;
  taskId?: string;
  undoMade?: () => Promise<void>;
}

/** A task title from an idea: its first line that is not a link, or "Link from a.cz" for a bare link. */
function taskTitleOf(body: string, url?: string): string {
  const lines = body
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const text = lines.find((l) => !/^https?:\/\//i.test(l));
  if (text) return text;
  return url ? `Link from ${linkDomain(url)}` : (lines[0] ?? '');
}

const short = (s: string) => {
  const line = s.trim().split('\n')[0] ?? '';
  return line.length > 40 ? `${line.slice(0, 40)}…` : line;
};

/** One captured item and what can be done with it. */
interface Item {
  id: string;
  body: string;
  url: string | null;
  /** The first words, for a screen reader. */
  label: string;
  age: string;
  /** What the item reads as ("Sat 19 Dec, 10:00, Family"), '' when nothing. */
  reads: string;
  open: () => void;
  makeTask: () => void;
  /** Only when it reads as an event and the calendar helper is connected. */
  makeEvent?: () => void;
  makeNote: () => void;
  move: (projectId: string) => void;
  archive: () => void;
  remove: () => void;
}
interface Project {
  id: string;
  name: string;
}

/** The active projects to choose from. */
function MoveTo({ projects, onMove, onCancel }: { projects: Project[]; onMove: (id: string) => void; onCancel: () => void }) {
  const t = useTheme();
  return (
    <View style={styles.projects}>
      {projects.length === 0 && <Text style={[styles.age, { color: t.mute }]}>No active projects</Text>}
      {projects.map((pr) => (
        <Chip key={pr.id} label={pr.name} accessibilityLabel={`Move to ${pr.name}`} onPress={() => onMove(pr.id)} />
      ))}
      <Chip label="Cancel" onPress={onCancel} />
    </View>
  );
}

function ItemText({ item, lines }: { item: Item; lines?: number }) {
  const t = useTheme();
  return item.url ? (
    <>
      <Text numberOfLines={1} style={[styles.title, { color: t.ink, fontWeight: '600' }]}>
        {linkDomain(item.url)}
      </Text>
      <Text numberOfLines={1} style={[styles.age, { color: t.link }]}>
        {item.url}
      </Text>
    </>
  ) : (
    <Text numberOfLines={lines} style={[styles.title, { color: t.ink }]}>
      {item.body}
    </Text>
  );
}

/** Below two columns: a card with the most likely action as words and the others under its round button. */
function ItemCard({ item, projects }: { item: Item; projects: Project[] }) {
  const t = useTheme();
  const [moving, setMoving] = useState(false);
  const [menu, setMenu] = useState(false);
  return (
    <View style={menu && { zIndex: 60 }}>
      <GlassCard style={styles.card}>
        <Pressable accessibilityRole="button" style={({ pressed }) => [styles.cardText, shrink(pressed)]} onPress={item.open}>
          <ItemText item={item} lines={3} />
          <Text style={[styles.age, { color: t.mute }]}>{[item.age, item.reads].filter(Boolean).join(', ')}</Text>
        </Pressable>
        <View style={styles.actions}>
          {item.makeEvent ? (
            <CardButton label="Make event" said={`Make event of ${item.label}`} onPress={item.makeEvent} />
          ) : (
            <CardButton label="Make task" said={`Make task of ${item.label}`} onPress={item.makeTask} />
          )}
          <QuietButtons.Provider value="column">
            <PhoneMenu
              page={item.label}
              onOpen={setMenu}
              items={[
                ...(item.makeEvent
                  ? [{ label: 'Make task', icon: ['check_circle', 'checkmark.circle'] as [string, string], onPress: item.makeTask }]
                  : []),
                { label: 'Make note', icon: ['description', 'doc.text'], onPress: item.makeNote },
                { label: 'Move to a project', icon: ['drive_file_move', 'folder'], onPress: () => setMoving(true) },
                { label: 'Archive', icon: ['archive', 'archivebox'], onPress: item.archive },
                { label: 'Delete', icon: ['delete', 'trash'], onPress: item.remove, danger: true },
              ]}
            />
          </QuietButtons.Provider>
        </View>
        {moving && <MoveTo projects={projects} onMove={item.move} onCancel={() => setMoving(false)} />}
      </GlassCard>
    </View>
  );
}

function CardButton({ label, said, onPress }: { label: string; said: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={said}
      onPress={onPress}
      style={({ pressed }) => [styles.cardButton, shrink(pressed)]}
    >
      <Text style={[styles.cardButtonText, { color: t.link }]}>{label}</Text>
    </Pressable>
  );
}

/** Beside the list on a wide PC window. */
function ItemDetail({ item, projects }: { item: Item; projects: Project[] }) {
  const t = useTheme();
  const [moving, setMoving] = useState(false);
  return (
    <PageScroll contentContainerStyle={styles.detail}>
      <View style={styles.detailTop}>
        <Text style={[styles.age, { color: t.mute, flex: 1 }]}>{item.age}</Text>
        <TextButton label="Edit" onPress={item.open} />
      </View>
      <Text selectable style={[styles.detailText, { color: t.ink }]}>
        {item.body}
      </Text>
      {!!item.url && /^https?:/i.test(item.url) && <TextButton label="Open the link" onPress={() => void Linking.openURL(item.url!)} />}
      {item.reads !== '' && <Text style={[styles.age, { color: t.mute }]}>{`Reads as ${item.reads}`}</Text>}
      <Button
        label={item.makeEvent ? 'Make event' : 'Make task'}
        accessibilityLabel={`Make ${item.makeEvent ? 'event' : 'task'} of ${item.label}`}
        onPress={item.makeEvent ?? item.makeTask}
        style={{ alignSelf: 'flex-start' }}
      />
      <RowGroup>
        {item.makeEvent && <NavRow title="Make task" label={`Make task of ${item.label}`} onPress={item.makeTask} />}
        <NavRow title="Make note" label={`Make note of ${item.label}`} onPress={item.makeNote} />
        <NavRow title="Move to a project" label={`Move ${item.label} to a project`} onPress={() => setMoving(!moving)} />
      </RowGroup>
      {moving && <MoveTo projects={projects} onMove={item.move} onCancel={() => setMoving(false)} />}
      <View style={styles.last}>
        <TextButton label="Archive" accessibilityLabel={`Archive ${item.label}`} onPress={item.archive} />
        <TextButton label="Delete" danger accessibilityLabel={`Delete ${item.label}`} onPress={item.remove} />
      </View>
    </PageScroll>
  );
}

export default function InboxScreen() {
  const t = useTheme();
  const router = useRouter();
  const service = useNotesService();
  const ideas = useNotes('inbox');
  const newTask = useNewTask();
  const records = useRecords();
  const projectEntries = useRecordList('projects');
  const activeProjects = projectEntries
    .filter((e) => e.fields.status === 'active' || e.fields.status === undefined)
    .map((e) => ({ id: String(e.fields.id), name: String(e.fields.name ?? e.path) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const split = useSplit();
  /** The item beside the list; the first one without a choice. */
  const [openId, setOpenId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState<Pending | null>(null);
  const refresh = useRefresh();
  const nextKey = useRef(0);
  const { makesAs, make } = useMakeFromCapture();
  // Capture stays <= 2 taps: the box takes the cursor whenever the Inbox gains focus (CaptureBox autoFocus).

  const run = useCallback((p: Promise<unknown>) => {
    p.catch((e) => console.warn('Inbox action failed', e));
  }, []);

  // A delete waiting for its toast happens now: another action started, or the screen closed.
  const pendingRef = useRef<Pending | null>(null);
  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);
  const settle = useCallback(() => {
    const p = pendingRef.current;
    if (p?.kind === 'delete') run(service.deleteFile(p.localId));
    pendingRef.current = null;
  }, [run, service]);
  useEffect(() => () => settle(), [settle]);

  const start = (kind: Pending['kind'], item: FileRecord, taskId?: string) => {
    settle();
    if (kind !== 'delete') run(service.archive(item.localId));
    const label = kind === 'archive' ? 'Archived' : kind === 'task' ? 'Task created' : 'Deleted';
    setPending({ key: ++nextKey.current, kind, localId: item.localId, label, taskId });
  };

  // What an item says about itself, read from the day it was captured ("zítra" stays that day).
  const readingOf = (item: FileRecord) => {
    const p = parseNote(item.content);
    const at = p.created ? new Date(p.created) : new Date();
    return readCapture(p.body, Number.isNaN(at.getTime()) ? new Date() : at);
  };
  const makeEvent = (item: FileRecord) => {
    settle();
    run(
      (async () => {
        const made = await make(readingOf(item));
        await service.archive(item.localId);
        setPending({ key: ++nextKey.current, kind: 'made', localId: item.localId, label: made.message, undoMade: made.undo });
      })(),
    );
  };

  const hidden = pending?.kind === 'delete' ? pending.localId : null;
  const visible = ideas.filter((r) => r.localId !== hidden);
  const q = query.trim().toLowerCase();
  const shown = q
    ? visible.filter((r) => {
        const p = parseNote(r.content);
        return `${p.body} ${String(p.extra.url ?? '')}`.toLowerCase().includes(q);
      })
    : visible;

  const itemOf = (rec: FileRecord): Item => {
    const p = parseNote(rec.content);
    const url = typeof p.extra.url === 'string' ? p.extra.url : null;
    const r = readingOf(rec);
    return {
      id: rec.localId,
      body: p.body,
      url,
      label: short(p.body),
      age: timeAgo(p.created),
      reads: readingLabel(r),
      open: () => router.push(`/note/${rec.localId}?from=inbox`),
      makeEvent: makesAs(r) === 'event' && r.title ? () => makeEvent(rec) : undefined,
      makeTask: () => {
        const read = r.kind !== 'idea' && r.title !== '' ? captureTask(r) : null;
        newTask(
          read
            ? { title: read.title, body: r.body, area: read.area, planned: read.planned, priority: r.priority }
            : { title: taskTitleOf(p.body, url ?? undefined), body: p.body.trim(), source: url ?? undefined },
          (taskId) => start('task', rec, taskId),
        );
      },
      move: (projectId) => run(service.moveTo(rec.localId, { project: projectId })),
      makeNote: () => run(service.makeNote(rec.localId)),
      archive: () => start('archive', rec),
      remove: () => start('delete', rec),
    };
  };
  const items = shown.map(itemOf);
  const open = items.find((x) => x.id === openId) ?? items[0];

  const list = (
    <PageScroll
      contentContainerStyle={split ? { gap: 10 } : styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refresh.refreshing} onRefresh={refresh.onRefresh} />}
    >
      <PageHeader title="Inbox" facts={visible.length ? `${visible.length} to go through` : 'Inbox zero'} />
      <CaptureBox
        autoFocus
        onMade={(made) => {
          settle();
          setPending({ key: ++nextKey.current, kind: 'made', localId: '', label: made.message, undoMade: made.undo });
        }}
      />

      <ConflictBanner />

      {/* Kept while a search is typed, so a filter never outlives its box. */}
      {(visible.length > 6 || query !== '') && (
        <TextField
          accessibilityLabel="Search the inbox"
          placeholder="Search the inbox"
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
        />
      )}

      {visible.length === 0 ? (
        <View style={styles.empty}>
          <SymbolView name={{ ios: 'tray', android: 'inbox', web: 'inbox' } as never} tintColor={t.onWall2} size={28} />
          <Text style={[styles.emptyText, { color: t.onWall2 }]}>Nothing to go through. Capture above.</Text>
        </View>
      ) : items.length === 0 ? (
        <Text style={[styles.emptyText, { color: t.onWall2 }]}>Nothing matches.</Text>
      ) : split ? (
        <RowGroup>
          {items.map((x) => (
            <NavRow
              key={x.id}
              id={x.id}
              title={x.url ? linkDomain(x.url) : x.body}
              sub={x.age}
              label={x.label}
              onPress={() => setOpenId(x.id)}
            />
          ))}
        </RowGroup>
      ) : (
        items.map((x) => <ItemCard key={x.id} item={x} projects={activeProjects} />)
      )}
    </PageScroll>
  );

  return (
    <TabScreen title="Inbox" back header={null}>
      {split ? (
        <Split
          selected={open?.id}
          list={list}
          detail={open ? <ItemDetail key={open.id} item={open} projects={activeProjects} /> : <EmptyDetail text="Nothing to go through." />}
        />
      ) : (
        list
      )}
      {pending && (
        <UndoToast
          key={pending.key}
          message={pending.label}
          onUndo={() => {
            if (pending.kind === 'made') {
              run(pending.undoMade?.() ?? Promise.resolve());
              if (pending.localId) run(service.unarchive(pending.localId));
            } else if (pending.kind !== 'delete') run(service.unarchive(pending.localId));
            if (pending.kind === 'task' && pending.taskId) run(records.remove(pending.taskId));
            pendingRef.current = null;
            setPending(null);
          }}
          onDone={() => {
            settle();
            setPending(null);
          }}
        />
      )}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 140, gap: 14, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  title: { fontSize: 16, lineHeight: 22 },
  age: { fontSize: 14, lineHeight: 19 },
  card: { paddingBottom: 4 },
  cardText: { gap: 2, minHeight: 44 },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardButton: { minHeight: 44, justifyContent: 'center' },
  cardButtonText: { fontSize: 16, fontWeight: '600' },
  projects: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingVertical: 8 },
  detail: { padding: 32, gap: 16, maxWidth: 720, width: '100%', alignSelf: 'center' },
  detailTop: { flexDirection: 'row', alignItems: 'center' },
  detailText: { fontSize: 20, lineHeight: 28, fontWeight: '600' },
  last: { flexDirection: 'row', gap: 16 },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 28 },
  emptyText: { fontSize: 16, textAlign: 'center' },
});
