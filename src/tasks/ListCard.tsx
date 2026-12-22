// A checklist card for Quick tasks or To buy: add with Enter, tick, remove (with 5 s Undo). Saves at once.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { useIndex } from '../data/useIndex';
import { updateFixedFile } from '../model/fixedFile';
import { useNotesStore } from '../notes/NotesContext';
import { Card } from '../ui/Card';
import { TextField } from '../ui/controls';
import { TickCircle } from '../ui/HabitRows';
import { RemovedRow, usePendingRemove } from '../ui/PendingRemove';
import { useTheme } from '../ui/useTheme';
import { LISTS, addItem, listItems, listPath, removeItem, tickItem, type ListId } from './lists';
import type { RecordFields } from '../records/records';
import { saveOrTell } from '../ui/notice';
import { rowPress } from '../ui/press';

export function ListCard({ listId }: { listId: ListId }) {
  const t = useTheme();
  const store = useNotesStore();
  const name = LISTS.find((l) => l.id === listId)!.name;
  const fields = useIndex((ix) => ix.byPath(listPath(listId))?.fields ?? null);
  const removals = usePendingRemove();
  const all = fields ? listItems(fields) : [];
  const items = all.filter((i) => !removals.removing(i.key)); // counted; a row waiting for Undo is not
  const [text, setText] = useState('');

  const change = (fn: (f: RecordFields) => RecordFields) =>
    saveOrTell(`${name} not saved`, () =>
      updateFixedFile(
        store,
        listPath(listId),
        'list',
        (f) => fn({ ...f, name }),
        () => new Date(),
      ),
    );

  const add = () => {
    const value = text.trim();
    if (!value) return;
    setText('');
    void change((f) => addItem(f, value));
  };

  const done = items.filter((i) => i.done).length;
  return (
    <View testID={`list-${listId}`}>
      <Card
        title={name}
        right={items.length > 0 ? <Text style={[t.type.small, { color: t.mute }]}>{`${done} of ${items.length} done`}</Text> : undefined}
      >
        {all.map((i) =>
          removals.removing(i.key) ? (
            <RemovedRow key={i.key} label={i.text} onUndo={() => removals.undo(i.key)} />
          ) : (
            <View key={i.key} style={styles.row}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={i.text}
                accessibilityState={{ checked: i.done }}
                onPress={() => void change((f) => tickItem(f, i.key, !i.done))}
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                  styles.main,
                  hovered && { backgroundColor: t.glass2, borderRadius: 10 },
                  rowPress(pressed),
                ]}
              >
                <TickCircle color={t.fill} checked={i.done} size={22} />
                <Text style={[t.type.body, { color: i.done ? t.mute : t.ink, flex: 1 }, i.done && styles.struck]}>{i.text}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${i.text}`}
                hitSlop={8}
                onPress={() => removals.remove(i.key, () => void change((f) => removeItem(f, i.key)))}
              >
                <Text style={{ color: t.mute, fontSize: 18 }}>×</Text>
              </Pressable>
            </View>
          ),
        )}
        <TextField
          accessibilityLabel={`Add to ${name}`}
          placeholder={`Add to ${name}`}
          value={text}
          onChangeText={setText}
          onSubmitEditing={add}
          blurOnSubmit={false}
          returnKeyType="done"
          containerStyle={{ marginTop: all.length ? t.space.sm : 0 }}
        />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 40, gap: 8 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  struck: { textDecorationLine: 'line-through' },
});
