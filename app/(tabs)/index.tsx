import type React from 'react';
import { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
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

export default function InboxScreen() {
  const t = useTheme();
  const router = useRouter();
  const service = useNotesService();
  const ideas = useNotes('inbox');
  const [text, setText] = useState('');
  const refresh = useRefresh();
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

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
    if (!value.trim()) return;
    try {
      await service.createIdea(value);
    } catch (e) {
      console.warn('Saving idea failed', e); // keep the text so nothing is lost
      return;
    }
    setText((cur) => (cur === value ? '' : cur));
  };

  return (
    <TabScreen
      title="Inbox"
      kicker={new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}>
      <TextInput
        ref={inputRef}
        autoFocus
        value={text}
        onChangeText={setText}
        onSubmitEditing={submit}
        placeholder="Capture an idea…"
        placeholderTextColor={t.muted}
        returnKeyType="done"
        blurOnSubmit={false}
        style={[styles.input, { color: t.text, borderColor: t.border, backgroundColor: t.card }]}
      />
      <ConflictBanner />
      <FlatList
        refreshing={refresh.refreshing}
        onRefresh={refresh.onRefresh}
        data={ideas}
        keyExtractor={(r) => r.localId}
        renderItem={({ item }) => {
          const p = parseNote(item.content);
          return (
            <View style={[styles.row, { borderColor: t.border }]}>
              <Pressable style={styles.rowMain} onPress={() => router.push(`/note/${item.localId}`)}>
                <Text numberOfLines={2} style={{ color: t.text, fontSize: 16 }}>
                  {p.body}
                </Text>
                <Text style={{ color: t.muted, fontSize: 12 }}>{timeAgo(p.created)}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => service.makeNote(item.localId)}>
                <Text style={[styles.action, { color: t.tint }]}>Make note</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => confirmDelete('Delete this idea?', () => service.deleteFile(item.localId))}>
                <Text style={[styles.action, { color: t.danger }]}>Delete</Text>
              </Pressable>
            </View>
          );
        }}
      />
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  input: { margin: 12, padding: 12, borderWidth: 1, borderRadius: 10, fontSize: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowMain: { flex: 1, gap: 2 },
  action: { padding: 8, fontSize: 14 },
});
