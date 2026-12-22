// Settings › Templates (stage 13): the outlines a new note can start with. A press opens one in the note
// editor, where its first line is its name; the arrows change the order, × deletes it with Undo.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useNotesService } from '../notes/NotesContext';
import { useTemplates } from '../notes/useTemplates';
import { removeWithUndo } from '../records/removeWithUndo';
import { Button } from '../ui/controls';
import { saveOrTell } from '../ui/notice';
import { Pressable } from '../ui/Pressable';
import { shrink } from '../ui/press';
import { useTheme } from '../ui/useTheme';
import { EditorCard, IconButton, move } from './ListEditor';

const openTemplate = (localId: string) => router.push(`/template/${localId}` as Href);

export function TemplatesEditor() {
  const t = useTheme();
  const service = useNotesService();
  const { list, add, fileOf, reorder } = useTemplates();
  const [busy, setBusy] = useState(false); // one change at a time: a double press would make two
  const run = (message: string, job: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    void saveOrTell(message, job).finally(() => setBusy(false));
  };
  const keys = list.map((x) => x.key);
  const go = (i: number, by: number) => run('Order not saved', () => reorder(move(keys, i, by)));
  return (
    <EditorCard
      title="Templates"
      hint="An empty note offers these to start with. Changing one doesn’t change notes you already made. On a PC any note can become one: ⋮ menu, Save as template."
      error={null}
    >
      {!list.length && <Text style={[t.type.body, { color: t.mute }]}>No templates yet.</Text>}
      {list.map((x, i) => (
        <View key={x.key} style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Edit ${x.name}`}
            onPress={() =>
              run('Template not opened', async () => {
                const file = await fileOf(x.key);
                if (file) openTemplate(file.localId);
              })
            }
            style={({ pressed }) => [styles.name, shrink(pressed)]}
          >
            <Text numberOfLines={2} style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>
              {x.name}
            </Text>
          </Pressable>
          <IconButton label={`Move ${x.name} up`} glyph="↑" disabled={i === 0} onPress={() => go(i, -1)} />
          <IconButton label={`Move ${x.name} down`} glyph="↓" disabled={i === list.length - 1} onPress={() => go(i, 1)} />
          <IconButton
            label={`Delete ${x.name}`}
            glyph="×"
            onPress={() =>
              run('Template not deleted', async () => {
                const file = await fileOf(x.key);
                if (file) await removeWithUndo('template', () => service.deleteFile(file.localId), service.restore);
              })
            }
          />
        </View>
      ))}
      <Button
        label="New template"
        variant="secondary"
        style={{ alignSelf: 'flex-start' }}
        onPress={() => run('Template not made', async () => openTemplate((await add()).localId))}
      />
    </EditorCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center' },
});
