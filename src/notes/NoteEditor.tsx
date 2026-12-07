import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Markdown from 'react-native-markdown-display';
import { useFocusEffect } from 'expo-router';
import { extractTitle, parseNote } from '../model/note';
import { useTheme } from '../ui/useTheme';
import { useNoteRecord, useNotesService } from './useNotes';
import { useNotesStore } from './NotesContext';
import { confirmDelete } from '../ui/confirm';

const SAVE_DELAY = 500;
const RENAME_DELAY = 5000;

/**
 * `onLocalIdChange` is called when the open note was removed by sync while being edited and the
 * editor's text was re-created as a new note: the parent should point its route param /
 * selection at the new id. The editor switches to the new id by itself either way.
 * `onDeleted` (when given, a Delete button is shown) is called after the user deleted the note:
 * the parent should close the editor (clear the selection / go back).
 */
export function NoteEditor({
  localId: propId,
  onLocalIdChange,
  onDeleted,
}: {
  localId: string;
  onLocalIdChange?: (id: string) => void;
  onDeleted?: () => void;
}) {
  const [moved, setMoved] = useState<{ from: string; to: string } | null>(null);
  const localId = moved && moved.from === propId ? moved.to : propId;
  const rec = useNoteRecord(localId);
  const t = useTheme();
  const propIdRef = useRef(propId);
  useLayoutEffect(() => {
    propIdRef.current = propId;
  });
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const onRecreated = useCallback(
    (to: string) => {
      // A late callback (after unmount or after the editor moved to another note) is ignored.
      if (!mounted.current || propIdRef.current !== propId) return;
      setMoved({ from: propId, to });
      onLocalIdChange?.(to);
    },
    [propId, onLocalIdChange],
  );
  if (rec === undefined || (rec && rec.localId !== localId)) return <View style={{ flex: 1, backgroundColor: t.paper }} />;
  if (rec === null) {
    return (
      <View style={[styles.center, { backgroundColor: t.paper }]}>
        <Text style={{ color: t.muted }}>Note not found</Text>
      </View>
    );
  }
  // key: remount (fresh local state) when a different note is selected
  return (
    <Editor
      key={localId}
      localId={localId}
      initialBody={parseNote(rec.content).body}
      content={rec.content}
      onRecreated={onRecreated}
      onDeleted={onDeleted}
    />
  );
}

const CONFLICT_NOTICE = 'Changed on another device — your version was saved as a copy';

function Editor({
  localId,
  initialBody,
  content,
  onRecreated,
  onDeleted,
}: {
  localId: string;
  initialBody: string;
  content: string; // the record's current stored content; changes when sync rewrites it
  onRecreated: (id: string) => void;
  onDeleted?: () => void;
}) {
  const service = useNotesService();
  const store = useNotesStore();
  const t = useTheme();
  const [body, setBody] = useState(initialBody);
  const [preview, setPreview] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const idRef = useRef(localId); // moves to the re-created note's id after 'recreated'
  const bodyRef = useRef(initialBody);
  const baseBodyRef = useRef(initialBody); // body last loaded from / saved to the store
  const pendingSave = useRef(false);
  const saving = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const renameTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onRecreatedRef = useRef(onRecreated); // a ref so flush/rename identities stay stable
  useLayoutEffect(() => {
    onRecreatedRef.current = onRecreated;
  });
  // Set when the user deletes the note: from then on nothing is saved, renamed or re-created
  // (the 'recreated' path is only for deletions made by sync, never for this one).
  const deleted = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const show = useCallback((next: string) => {
    bodyRef.current = next;
    baseBodyRef.current = next;
    if (alive.current) setBody(next);
  }, []);

  // Adopt the stored body when nothing typed is pending (so the cursor never jumps while typing).
  const refresh = useCallback(async () => {
    if (pendingSave.current || saving.current) return;
    const r = await store.get(idRef.current);
    if (!r || r.deleted || pendingSave.current || saving.current) return;
    const stored = parseNote(r.content).body;
    if (stored !== bodyRef.current) show(stored);
    else baseBodyRef.current = stored;
  }, [store, show]);

  // Always the latest flushOnce (set after each render), so `flush` keeps a stable identity.
  const flushOnceRef = useRef<() => Promise<void>>(async () => undefined);
  const flushChain = useRef<Promise<void>>(Promise.resolve());
  // Flushes run one after another, so a flush requested during a save waits for it.
  const flush = useCallback((): Promise<void> => {
    const run = flushChain.current.catch(() => undefined).then(() => flushOnceRef.current());
    flushChain.current = run;
    return run;
  }, []);

  const flushOnce = async (): Promise<void> => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    if (deleted.current) pendingSave.current = false;
    if (!pendingSave.current) return;
    pendingSave.current = false;
    saving.current = true;
    const sent = bodyRef.current;
    try {
      const res = await service.saveBody(idRef.current, sent, baseBodyRef.current);
      if (alive.current) setSaveFailed(false);
      if (res.kind === 'saved') {
        baseBodyRef.current = sent;
      } else if (res.kind === 'recreated') {
        idRef.current = res.localId;
        baseBodyRef.current = sent;
        onRecreatedRef.current(res.localId);
      } else {
        const r = await store.get(idRef.current);
        // Keystrokes typed while saving also belong to the copy, never to the original.
        let copied = sent;
        while (bodyRef.current !== copied) {
          const next = bodyRef.current;
          await service.saveBody(res.copyLocalId, next, copied);
          copied = next;
        }
        pendingSave.current = false;
        if (saveTimer.current) clearTimeout(saveTimer.current);
        saveTimer.current = null;
        if (r && !r.deleted) show(parseNote(r.content).body);
        if (alive.current) setNotice(CONFLICT_NOTICE);
      }
    } catch (e) {
      pendingSave.current = true; // keep it pending so a later flush retries
      if (alive.current) setSaveFailed(true);
      console.warn('Saving note failed', e);
      throw e;
    } finally {
      saving.current = false;
    }
    if (pendingSave.current) {
      // typed while saving: save again soon
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        flush().catch(() => undefined);
      }, SAVE_DELAY);
    } else {
      await refresh(); // a sync write may have landed while we were saving
    }
  };
  useLayoutEffect(() => {
    flushOnceRef.current = flushOnce;
  });

  // The stored record changed (sync download / conflict resolution, or our own save).
  useEffect(() => {
    refresh().catch(() => undefined);
  }, [content, refresh]);

  const rename = useCallback(async () => {
    if (renameTimer.current) clearTimeout(renameTimer.current);
    renameTimer.current = null;
    await flush(); // save before renaming
    if (deleted.current) return;
    await service.applyTitleRename(idRef.current);
  }, [service, flush]);

  // Flush pending keystrokes when the app is backgrounded or the page is hidden/unloaded.
  useEffect(() => {
    const go = () => {
      flush().catch(() => undefined);
    };
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'inactive' || st === 'background') go();
    });
    const onVis = () => {
      if (document.visibilityState === 'hidden') go();
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('pagehide', go);
      document.addEventListener('visibilitychange', onVis);
    }
    return () => {
      sub.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('pagehide', go);
        document.removeEventListener('visibilitychange', onVis);
      }
    };
  }, [flush]);

  const onDelete = () => {
    confirmDelete('Delete this note?', () => {
      (async () => {
        if (renameTimer.current) clearTimeout(renameTimer.current);
        renameTimer.current = null;
        // Save what was typed first (a save already running finishes), so if the delete fails
        // nothing typed is lost; then block every later save before deleting.
        await flush();
        deleted.current = true;
        pendingSave.current = false;
        if (saveTimer.current) clearTimeout(saveTimer.current);
        saveTimer.current = null;
        try {
          await service.deleteFile(idRef.current);
        } catch (e) {
          deleted.current = false;
          console.warn('Deleting note failed', e);
          return;
        }
        onDeleted?.();
      })().catch((e) => console.warn('Deleting note failed', e));
    });
  };

  const onChange = (next: string) => {
    if (deleted.current) return;
    const titleChanged = extractTitle(next) !== extractTitle(bodyRef.current);
    bodyRef.current = next;
    setBody(next);
    pendingSave.current = true;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      flush().catch(() => undefined); // failure is surfaced via saveFailed
    }, SAVE_DELAY);
    if (titleChanged) {
      if (renameTimer.current) clearTimeout(renameTimer.current);
      renameTimer.current = setTimeout(() => {
        rename().catch(() => undefined);
      }, RENAME_DELAY);
    }
  };

  // Blur (leaving the screen/tab) and unmount: flush the save, then rename.
  useFocusEffect(
    useCallback(
      () => () => {
        rename().catch(() => undefined);
      },
      [rename],
    ),
  );
  useEffect(
    () => () => {
      rename().catch(() => undefined);
    },
    [rename],
  );

  const mdStyle = {
    body: { color: t.text, fontSize: 16 },
    code_inline: { backgroundColor: t.card, color: t.text },
    code_block: { backgroundColor: t.card, color: t.text, borderColor: t.border },
    fence: { backgroundColor: t.card, color: t.text, borderColor: t.border },
    blockquote: { backgroundColor: t.card },
    hr: { backgroundColor: t.border },
  };

  return (
    <View style={[styles.flex, { backgroundColor: t.paper }]}>
      <View style={[styles.toggle, { borderColor: t.border }]}>
        {(['Edit', 'Preview'] as const).map((label) => {
          const active = (label === 'Preview') === preview;
          return (
            <Pressable key={label} accessibilityRole="button" onPress={() => setPreview(label === 'Preview')}>
              <Text style={[styles.toggleText, { color: active ? t.tint : t.muted, fontWeight: active ? '700' : '400' }]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
        {saveFailed && <Text style={[styles.toggleText, { color: t.danger, marginLeft: 'auto' }]}>Not saved</Text>}
        {onDeleted && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Delete note"
            onPress={onDelete}
            style={saveFailed ? undefined : { marginLeft: 'auto' }}>
            <Text style={[styles.toggleText, { color: t.danger }]}>Delete</Text>
          </Pressable>
        )}
      </View>
      {notice && (
        <Pressable accessibilityRole="button" accessibilityHint="Dismiss" onPress={() => setNotice(null)} style={[styles.notice, { backgroundColor: t.card, borderColor: t.border }]}>
          <Text style={{ color: t.text }}>{notice}</Text>
        </Pressable>
      )}
      {preview ? (
        <ScrollView contentContainerStyle={styles.pad}>
          <Markdown style={mdStyle}>{body}</Markdown>
        </ScrollView>
      ) : (
        <TextInput
          multiline
          value={body}
          onChangeText={onChange}
          placeholder="Write in Markdown…"
          placeholderTextColor={t.muted}
          textAlignVertical="top"
          style={[styles.input, { color: t.text }]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  toggle: { flexDirection: 'row', gap: 16, paddingHorizontal: 16, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  toggleText: { fontSize: 15, paddingVertical: 4 },
  input: { flex: 1, padding: 16, fontSize: 16 },
  pad: { padding: 16 },
  notice: { paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
});
