import type React from 'react';
import { useCallback, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputKeyPressEvent,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useFocusEffect, useRouter } from 'expo-router';
import { useNotes, useNotesService } from '@/src/notes/useNotes';
import { parseNote } from '@/src/model/note';
import { confirmDelete } from '@/src/ui/confirm';
import { timeAgo } from '@/src/ui/format';
import { useTheme } from '@/src/ui/useTheme';
import { ConflictBanner } from '@/src/ui/ConflictBanner';
import { useRefresh } from '@/src/ui/useRefresh';
import { useFocusOnActive } from '@/src/ui/useFocusOnActive';
import { TabScreen } from '@/src/ui/TabScreen';
import { GlassCard } from '@/src/ui/glass';
import { Button, TextField, withAlpha } from '@/src/ui/controls';

export default function InboxScreen() {
  const t = useTheme();
  const router = useRouter();
  const service = useNotesService();
  const ideas = useNotes('inbox');
  const [text, setText] = useState('');
  const refresh = useRefresh();
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const saving = useRef(false);

  // Capture stays <= 2 taps: focus the box whenever the Inbox tab gains focus.
  useFocusEffect(
    useCallback(() => {
      const id = setTimeout(() => inputRef.current?.focus(), 0);
      return () => clearTimeout(id);
    }, []),
  );
  // ...and again when the app returns to the foreground while the Inbox is the focused screen.
  useFocusOnActive(() => inputRef.current?.focus());

  const submit = async () => {
    const value = text;
    if (!value.trim() || saving.current) return;
    saving.current = true;
    try {
      await service.createIdea(value);
    } catch (e) {
      console.warn('Saving idea failed', e); // keep the text so nothing is lost
      return;
    } finally {
      saving.current = false;
    }
    setText((cur) => (cur === value ? '' : cur));
  };

  // PC: Enter saves, Shift+Enter starts a new line (the box is multiline so long ideas wrap).
  const onKeyPress = (e: TextInputKeyPressEvent) => {
    const ev = e as unknown as { nativeEvent: { key: string; shiftKey?: boolean }; preventDefault?: () => void };
    if (Platform.OS === 'web' && ev.nativeEvent.key === 'Enter' && !ev.nativeEvent.shiftKey) {
      ev.preventDefault?.();
      submit();
    }
  };

  return (
    <TabScreen
      title="Inbox"
      kicker={new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refresh.refreshing} onRefresh={refresh.onRefresh} />}>
        <GlassCard style={styles.capture}>
          <TextField
            ref={inputRef}
            autoFocus
            multiline
            submitBehavior="submit"
            value={text}
            onChangeText={setText}
            onSubmitEditing={submit}
            onKeyPress={onKeyPress}
            placeholder="Capture an idea…"
            returnKeyType="done"
            style={styles.captureField}
          />
          {text.trim() ? (
            <View style={styles.saveRow}>
              <Button label="Save" onPress={submit} />
            </View>
          ) : null}
        </GlassCard>

        <ConflictBanner />

        {ideas.length === 0 ? (
          <View style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: withAlpha(t.fill, 0.14) }]}>
              <SymbolView
                name={{ ios: 'tray', android: 'inbox', web: 'inbox' } as never}
                tintColor={t.fill}
                size={26}
              />
            </View>
            <Text style={[styles.emptyText, { color: t.onWall2 }]}>Nothing captured yet — type above.</Text>
          </View>
        ) : (
          <GlassCard style={styles.list}>
            {ideas.map((item, i) => {
              const p = parseNote(item.content);
              const last = i === ideas.length - 1;
              return (
                <View
                  key={item.localId}
                  style={[
                    styles.row,
                    !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.line },
                  ]}>
                  <Pressable
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.rowMain, pressed && { opacity: 0.6 }]}
                    onPress={() => router.push(`/note/${item.localId}`)}>
                    <Text numberOfLines={2} style={[styles.rowTitle, { color: t.ink }]}>
                      {p.body}
                    </Text>
                    <Text style={[styles.rowTime, { color: t.mute }]}>{timeAgo(p.created)}</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    hitSlop={6}
                    onPress={() => service.makeNote(item.localId)}
                    style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}>
                    <Text style={[styles.actionText, { color: t.link }]}>Make note</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Delete idea"
                    hitSlop={6}
                    onPress={() => confirmDelete('Delete this idea?', () => service.deleteFile(item.localId))}
                    style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}>
                    <SymbolView
                      name={{ ios: 'trash', android: 'delete', web: 'delete' } as never}
                      tintColor={t.danger}
                      size={18}
                    />
                  </Pressable>
                </View>
              );
            })}
          </GlassCard>
        )}
      </ScrollView>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 24, gap: 14 },
  capture: { gap: 12 },
  captureField: { minHeight: 88, maxHeight: 220, textAlignVertical: 'top' },
  saveRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  list: { paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 52, paddingVertical: 8 },
  rowMain: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16 },
  rowTime: { fontSize: 13 },
  action: { paddingHorizontal: 8, paddingVertical: 8, minHeight: 36, justifyContent: 'center' },
  actionText: { fontSize: 14, fontWeight: '500' },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 28 },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 15 },
});
