// Inbox (spec 8.6), in obsidian_glass's look: what was captured, newest first, to be made into a
// note, a task or a project's note, archived or deleted. Archive and Delete show Undo for 5 s; a delete
// happens only when that time is up, so Undo never has to restore a file. Make task opens the New task
// dialog filled from the idea and archives the idea once the task is created.
// Smart capture (Phase 4, C): an item shows what it reads as ("Sat 19 Dec, 10:00, Family", read from the
// day it was captured); Make event makes that event at once and archives the item (with Undo), and Make
// task opens filled with the day, time and area. The capture box can make them straight away too.
import { PageHeader } from '@/src/ui/PageHeader';
import { Pressable } from '@/src/ui/Pressable';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, StyleSheet, Text, View } from 'react-native';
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
import { Chip, TextField, withAlpha } from '@/src/ui/controls';
import { CaptureBox } from '@/src/ui/CaptureBox';
import { captureTask, readCapture, readingLabel } from '@/src/capture/read';
import { useMakeFromCapture } from '@/src/capture/useMakeFromCapture';
import { UndoToast } from '@/src/ui/UndoToast';
import { useNewTask } from '@/src/tasks/NewTask';
import { useRecordList, useRecords } from '@/src/records/useRecords';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '@/src/ui/PageScroll';
import { shrink } from '@/src/ui/press';
import { TOUCH } from '@/src/ui/touch';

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

function IdeaRow({
  item,
  last,
  onOpen,
  onMakeTask,
  reads,
  onMakeEvent,
  onMoveTo,
  onMakeNote,
  onArchive,
  onDelete,
}: {
  item: FileRecord;
  last: boolean;
  onOpen: () => void;
  onMakeTask: () => void;
  /** What the item reads as ("Sat 19 Dec, 10:00, Family"), '' when nothing. */
  reads: string;
  /** Only when it reads as an event and the calendar helper is connected. */
  onMakeEvent?: () => void;
  /** The active projects, and what choosing one does. */
  onMoveTo: { projects: { id: string; name: string }[]; move: (projectId: string) => void };
  onMakeNote: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  const t = useTheme();
  const p = parseNote(item.content);
  const url = typeof p.extra.url === 'string' ? p.extra.url : null;
  const label = short(p.body);
  const [moving, setMoving] = useState(false);
  const action = (text: string, a11y: string, onPress: () => void, color: string = t.link) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      style={({ pressed }) => [styles.action, shrink(pressed)]}
    >
      <Text style={[styles.actionText, { color }]}>{text}</Text>
    </Pressable>
  );
  return (
    <View style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.line }]}>
      <Pressable accessibilityRole="button" style={({ pressed }) => [styles.rowMain, shrink(pressed)]} onPress={onOpen}>
        {url ? (
          <>
            <Text numberOfLines={1} style={[styles.rowTitle, { color: t.ink, fontWeight: '600' }]}>
              {linkDomain(url)}
            </Text>
            <Text numberOfLines={1} style={[styles.rowTime, { color: t.link }]}>
              {url}
            </Text>
          </>
        ) : (
          <Text numberOfLines={3} style={[styles.rowTitle, { color: t.ink }]}>
            {p.body}
          </Text>
        )}
        <View style={styles.meta}>
          <Text style={[styles.rowTime, { color: t.mute }]}>{timeAgo(p.created)}</Text>
          {reads !== '' && <Text style={[styles.pill, { color: t.fill, backgroundColor: withAlpha(t.fill, 0.12) }]}>{reads}</Text>}
        </View>
      </Pressable>
      <View style={styles.actions}>
        {onMakeEvent && action('Make event', `Make event of ${label}`, onMakeEvent)}
        {action('Make task', `Make task of ${label}`, onMakeTask)}
        {action('Move to', `Move ${label} to a project`, () => setMoving(!moving))}
        {action('Make note', `Make note of ${label}`, onMakeNote)}
        {action('Archive', `Archive ${label}`, onArchive)}
        {action('Delete', `Delete ${label}`, onDelete, t.danger)}
      </View>
      {moving && (
        <View style={styles.projects}>
          {onMoveTo.projects.length === 0 && <Text style={[styles.rowTime, { color: t.mute }]}>No active projects</Text>}
          {onMoveTo.projects.map((pr) => (
            <Chip key={pr.id} label={pr.name} accessibilityLabel={`Move to ${pr.name}`} onPress={() => onMoveTo.move(pr.id)} />
          ))}
          <Chip label="Cancel" onPress={() => setMoving(false)} />
        </View>
      )}
    </View>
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

  return (
    <TabScreen
      title="Inbox"
      back
      header={<PageHeader title="Inbox" facts={visible.length ? `${visible.length} to go through` : 'Inbox zero'} />}
    >
      <PageScroll
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refresh.refreshing} onRefresh={refresh.onRefresh} />}
      >
        <CaptureBox
          autoFocus
          tall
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
            <View style={[styles.emptyIcon, { backgroundColor: withAlpha(t.fill, 0.14) }]}>
              <SymbolView name={{ ios: 'tray', android: 'inbox', web: 'inbox' } as never} tintColor={t.fill} size={26} />
            </View>
            <Text style={[styles.emptyText, { color: t.onWall2 }]}>Nothing to go through. Capture above.</Text>
          </View>
        ) : shown.length === 0 ? (
          <Text style={[styles.emptyText, { color: t.onWall2, textAlign: 'center' }]}>Nothing matches.</Text>
        ) : (
          <GlassCard style={styles.list}>
            {shown.map((item, i) => (
              <IdeaRow
                key={item.localId}
                item={item}
                last={i === shown.length - 1}
                onOpen={() => router.push(`/note/${item.localId}?from=inbox`)}
                reads={readingLabel(readingOf(item))}
                onMakeEvent={makesAs(readingOf(item)) === 'event' && readingOf(item).title ? () => makeEvent(item) : undefined}
                onMakeTask={() => {
                  const p = parseNote(item.content);
                  const url = typeof p.extra.url === 'string' ? p.extra.url : undefined;
                  const r = readingOf(item);
                  const read = r.kind !== 'idea' && r.title !== '' ? captureTask(r) : null;
                  newTask(
                    read
                      ? { title: read.title, body: r.body, area: read.area, planned: read.planned, priority: r.priority }
                      : { title: taskTitleOf(p.body, url), body: p.body.trim(), source: url },
                    (taskId) => start('task', item, taskId),
                  );
                }}
                onMoveTo={{ projects: activeProjects, move: (projectId) => run(service.moveTo(item.localId, { project: projectId })) }}
                onMakeNote={() => run(service.makeNote(item.localId))}
                onArchive={() => start('archive', item)}
                onDelete={() => start('delete', item)}
              />
            ))}
          </GlassCard>
        )}
      </PageScroll>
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
  sub: { fontSize: 15, fontWeight: '600' },
  list: { paddingVertical: 4 },
  row: { gap: 4, paddingVertical: 10 },
  rowMain: { gap: 2, minHeight: TOUCH ? 44 : undefined },
  rowTitle: { fontSize: 16 },
  rowTime: { fontSize: 13 },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  pill: { fontSize: 12, fontWeight: '600', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', marginLeft: -8 },
  projects: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 4 },
  // Their rows wrap, so each needs its own 44 px to a finger; an area reaching past the word would cover the next row.
  action: { paddingHorizontal: 8, paddingVertical: 6, minHeight: TOUCH ? 44 : 32, justifyContent: 'center' },
  actionText: { fontSize: 14, fontWeight: '600' },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 28 },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 15 },
});
