// "Add to To buy" under a recipe's ingredients (stage 13): untick what is at home, and the rest goes to the
// To buy list on Tasks. What waits on the list already starts unticked.
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useIndex } from '../data/useIndex';
import { useNotesStore } from '../notes/NotesContext';
import { changeList } from '../tasks/changeList';
import { addMany, listPath, removeItem, toBuyFrom } from '../tasks/lists';
import { Button } from '../ui/controls';
import { TickCircle } from '../ui/HabitRows';
import { offerUndo } from '../ui/notice';
import { Pressable } from '../ui/Pressable';
import { rowPress } from '../ui/press';
import { SectionTitle, TextButton } from '../ui/SectionTitle';
import { useTheme } from '../ui/useTheme';

/** The ingredients under their title; "+ To buy" puts the choice in their place. */
export function ToBuyPicker({ title, lines, children }: { title: string; lines: string[]; children: ReactNode }) {
  const t = useTheme();
  const store = useNotesStore();
  const list = useIndex((ix) => ix.byPath(listPath('to-buy'))?.fields);
  const [open, setOpen] = useState(false);
  const [turned, setTurned] = useState<string[]>([]); // the rows pressed: the other way round than they started
  const items = toBuyFrom(lines, list ?? {});
  const isOn = (i: (typeof items)[number]) => i.listed === turned.includes(i.text);
  const chosen = items.filter(isOn).map((i) => i.text);
  const close = () => {
    setOpen(false);
    setTurned([]);
  };

  const add = async () => {
    close();
    let keys: string[] = [];
    const saved = await changeList(store, 'to-buy', (f) => {
      const next = addMany(f, chosen);
      keys = next.keys;
      return next.fields;
    });
    if (saved)
      offerUndo(
        `Added ${chosen.length} to To buy`,
        () => void changeList(store, 'to-buy', (f) => keys.reduce((x, k) => removeItem(x, k), f)),
      );
  };

  if (!open)
    return (
      <View style={styles.all}>
        <SectionTitle
          title={title}
          right={items.length > 0 && <TextButton label="+ To buy" accessibilityLabel="Add to To buy" onPress={() => setOpen(true)} />}
        />
        {children}
      </View>
    );
  return (
    <View style={styles.all}>
      <SectionTitle title={title} />
      <Text style={[t.type.small, { color: t.mute }]}>Untick what you have at home.</Text>
      <View>
        {items.map((i) => (
          <Pressable
            key={i.text}
            accessibilityRole="checkbox"
            accessibilityLabel={i.listed ? `${i.text}, on the list` : i.text}
            accessibilityState={{ checked: isOn(i) }}
            onPress={() => setTurned((x) => (x.includes(i.text) ? x.filter((y) => y !== i.text) : [...x, i.text]))}
            style={({ pressed }) => [styles.row, rowPress(pressed)]}
          >
            <TickCircle color={t.fill} checked={isOn(i)} size={22} />
            <Text style={[t.type.body, { color: isOn(i) ? t.ink : t.mute, flex: 1 }]}>{i.text}</Text>
            {i.listed && <Text style={[t.type.small, { color: t.mute }]}>on the list</Text>}
          </Pressable>
        ))}
      </View>
      <View style={styles.buttons}>
        <Button label={`Add ${chosen.length} to To buy`} disabled={!chosen.length} onPress={() => void add()} />
        <Button label="Cancel" variant="secondary" onPress={close} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: 6 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40, paddingVertical: 6 },
});
