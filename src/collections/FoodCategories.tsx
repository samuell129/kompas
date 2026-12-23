// Recipe categories are the owner's (20 Dec: "i can not create new and remove old"): a sheet on Food
// adds and removes them; the list is saved in the shared settings. Removing one leaves the recipes
// that use it as they are (the recipe page still shows it there).
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Modal } from '../ui/Modal';
import { useSaveSettings } from '../settings/ListEditor';
import { useSharedSettings } from '../settings/useSharedSettings';
import { Button, Chip, TextField } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { useGrowIn } from '../ui/motion';
import { SECTION_HEADING } from '../ui/heading';

/** The categories offered for recipes, in the owner's order. */
export const useFoodCategories = () => useSharedSettings().foodCategories;

export function FoodCategoriesSheet({ onClose }: { onClose: () => void }) {
  const t = useTheme();
  const grow = useGrowIn();
  const cats = useFoodCategories();
  const { save, error } = useSaveSettings();
  const [name, setName] = useState('');
  const add = () => {
    const c = name.trim();
    setName('');
    if (c)
      save((s) => ({
        foodCategories: s.foodCategories.some((x) => x.toLowerCase() === c.toLowerCase()) ? s.foodCategories : [...s.foodCategories, c],
      }));
  };
  const remove = (c: string) => save((s) => ({ foodCategories: s.foodCategories.filter((x) => x !== c) }));
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: 'rgba(0,0,0,0.35)' }]}>
        <GlassCard testID="food-categories" style={[styles.sheet, grow, { gap: t.space.md }]}>
          <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
            Recipe categories
          </Text>
          <View style={styles.chips}>
            {cats.map((c) => (
              <Chip key={c} label={`${c}  ×`} accessibilityLabel={`Remove ${c}`} onPress={() => remove(c)} />
            ))}
            {!cats.length && <Text style={[t.type.small, { color: t.mute }]}>No categories yet.</Text>}
          </View>
          <View style={[styles.row, { gap: t.space.sm }]}>
            <TextField
              accessibilityLabel="New category"
              placeholder="New category"
              value={name}
              onChangeText={setName}
              onSubmitEditing={add}
              containerStyle={{ flex: 1, minWidth: 0 }}
              style={{ width: '100%' }}
            />
            <Button label="Add" variant="secondary" onPress={add} disabled={!name.trim()} />
          </View>
          {error && <Text style={[t.type.small, { color: t.danger }]}>{error}</Text>}
          <View style={styles.buttons}>
            <Button label="Done" onPress={onClose} />
          </View>
        </GlassCard>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  sheet: { width: '100%', maxWidth: 440, padding: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center' },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end' },
});
