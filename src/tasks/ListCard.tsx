// A checklist card for Quick tasks or To buy: add with Enter, tick, remove (with 5 s Undo). Saves at once.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { useIndex } from '../data/useIndex';
import { useNotesStore } from '../notes/NotesContext';
import { Card } from '../ui/Card';
import { TextField } from '../ui/controls';
import { TickCircle } from '../ui/HabitRows';
import { RemovedRow, usePendingRemove } from '../ui/PendingRemove';
import { useTheme } from '../ui/useTheme';
import { changeList } from './changeList';
import { LISTS, addItem, listItems, listPath, removeItem, tickItem, type ListId } from './lists';
import type { RecordFields } from '../records/records';
import { useStrike } from '../ui/motion';
import { rowPress } from '../ui/press';
import { usePaper } from '../ui/paper';

/** A line's words; the line through them is drawn when it gets ticked. */
function Struck({ done, children }: { done: boolean; children: string }) {
  return <Text style={useStrike(done)}>{children}</Text>;
}

export function ListCard({ listId }: { listId: ListId }) {
  const t = useTheme();
  const store = useNotesStore();
  const name = LISTS.find((l) => l.id === listId)!.name;
  const fields = useIndex((ix) => ix.byPath(listPath(listId))?.fields ?? null);
  const removals = usePendingRemove();
  const all = fields ? listItems(fields) : [];
  const items = all.filter((i) => !removals.removing(i.key)); // counted; a row waiting for Undo is not
  const [text, setText] = useState('');

  const change = (fn: (f: RecordFields) => RecordFields) => changeList(store, listId, fn);

  const add = () => {
    const value = text.trim();
    if (!value) return;
    setText('');
    void change((f) => addItem(f, value));
  };

  const done = items.filter((i) => i.done).length;
  const paper = usePaper('content', { on: listId === 'to-buy' && items.length > 0, label: 'Export To buy to PDF…' });
  return (
    <View testID={`list-${listId}`} {...paper}>
      <Card
        title={name}
        right={items.length > 0 ? <Text style={[t.type.small, { color: t.onWall2 }]}>{`${done} of ${items.length} done`}</Text> : undefined}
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
                <Text style={[t.type.body, { color: i.done ? t.mute : t.ink, flex: 1 }]}>
                  <Struck done={i.done}>{i.text}</Struck>
                </Text>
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
});
