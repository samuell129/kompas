// "Start with a template" in an empty note (owner's pick A, docs/mockups/note-templates.png): gone with the
// first typed letter.
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Chip } from '../ui/controls';
import { useTheme } from '../ui/useTheme';
import type { NoteTemplate } from './templates';
import { useTemplates } from './useTemplates';

export function TemplateChips({ onPick }: { onPick: (t: NoteTemplate) => void }) {
  const t = useTheme();
  const { list } = useTemplates();
  if (!list.length) return null;
  return (
    <View testID="template-chips" style={styles.box}>
      <Text style={[t.type.small, { color: t.mute }]}>Start with a template</Text>
      {/* Many templates scroll instead of filling a phone. */}
      <ScrollView style={{ maxHeight: 132 }} keyboardShouldPersistTaps="handled">
        <View style={styles.chips}>
          {list.map((x) => (
            <Chip
              key={x.key}
              label={x.name.length > 40 ? `${x.name.slice(0, 39).trim()}…` : x.name}
              accessibilityLabel={`Start with ${x.name}`}
              onPress={() => onPick(x)}
            />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 2 },
});
