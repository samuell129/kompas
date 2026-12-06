import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Markdown from 'react-native-markdown-display';
import { useFocusEffect } from 'expo-router';
import { extractTitle, parseNote } from '../model/note';
import { useTheme } from '../ui/useTheme';
import { useNoteRecord, useNotesService } from './useNotes';

const SAVE_DELAY = 500;
const RENAME_DELAY = 5000;

export function NoteEditor({ localId }: { localId: string }) {
  const rec = useNoteRecord(localId);
  const t = useTheme();
  if (rec === undefined || (rec && rec.localId !== localId)) return <View style={{ flex: 1, backgroundColor: t.bg }} />;
  if (rec === null) {
    return (
      <View style={[styles.center, { backgroundColor: t.bg }]}>
        <Text style={{ color: t.muted }}>Note not found</Text>
      </View>
    );
  }
  // key: remount (fresh local state) when a different note is selected
  return <Editor key={localId} localId={localId} initialBody={parseNote(rec.content).body} />;
}

function Editor({ localId, initialBody }: { localId: string; initialBody: string }) {
  const service = useNotesService();
  const t = useTheme();
  const [body, setBody] = useState(initialBody);
  const [preview, setPreview] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const bodyRef = useRef(initialBody);
  const pendingSave = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const renameTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    if (pendingSave.current) {
      pendingSave.current = false;
      try {
        await service.saveBody(localId, bodyRef.current);
        setSaveFailed(false);
      } catch (e) {
        pendingSave.current = true; // keep it pending so a later flush retries
        setSaveFailed(true);
        console.warn('Saving note failed', e);
        throw e;
      }
    }
  }, [service, localId]);

  const rename = useCallback(async () => {
    if (renameTimer.current) clearTimeout(renameTimer.current);
    renameTimer.current = null;
    await flush(); // save before renaming
    await service.applyTitleRename(localId);
  }, [service, localId, flush]);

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

  const onChange = (next: string) => {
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
    <View style={[styles.flex, { backgroundColor: t.bg }]}>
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
      </View>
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
});
