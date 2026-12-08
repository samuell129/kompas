// A tab that arrives in a later stage: its title and one glass card saying which stage.
import { StyleSheet, Text, View } from 'react-native';
import { TabScreen } from './TabScreen';
import { GlassCard } from './glass';
import { useTheme } from './useTheme';

export function ComingLater({ title, stage }: { title: string; stage: string }) {
  const t = useTheme();
  return (
    <TabScreen title={title}>
      <View style={styles.content}>
        <GlassCard>
          <Text style={[styles.text, { color: t.ink }]}>{`Coming in stage ${stage}.`}</Text>
        </GlassCard>
      </View>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16 },
  text: { fontSize: 16 },
});
