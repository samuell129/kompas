// "On this day" under the agenda (owner's pick A, docs/mockups/on-this-day.png): what a week, a month and
// a year ago left behind. No card when there is nothing. A press opens that day; a note's title, the note.
import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useIndex } from '../data/useIndex';
import { memoriesOf, type Memory } from '../days/memories';
import { dayPath } from '../days/days';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useTasks } from '../tasks/TasksScreen';
import { Card } from '../ui/Card';
import { Pressable } from '../ui/Pressable';
import { shrink } from '../ui/press';
import { useTheme } from '../ui/appearance';

function Row({ m, first }: { m: Memory; first: boolean }) {
  const t = useTheme();
  const small = [t.type.small, { color: t.mute }];
  const quote = !!m.text && (
    <View style={{ gap: 4 }}>
      <Text style={small} numberOfLines={2}>
        {m.about}
      </Text>
      <View style={[styles.quote, { borderLeftColor: t.line }]}>
        <Text style={[t.type.body, { color: t.ink }]} numberOfLines={4}>
          {m.text}
        </Text>
      </View>
    </View>
  );
  const lines = m.lines.map((l) => (
    <Text key={l} style={small} numberOfLines={2}>
      {l}
    </Text>
  ));
  const head = (
    <View style={styles.head}>
      <Text style={[t.type.body, { color: t.ink, fontWeight: '600', flex: 1 }]}>{m.label}</Text>
      <Text style={small}>{`${m.date} ›`}</Text>
    </View>
  );
  const day = (children: ReactNode, said: (string | undefined)[]) => (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={[`${m.label}, ${m.date}`, ...said].filter(Boolean).join('. ')}
      onPress={() => router.push(`/day/${m.key}` as Href)}
      style={({ pressed }) => [styles.press, shrink(pressed)]}
    >
      {children}
    </Pressable>
  );
  return (
    <View style={[styles.row, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line }]}>
      {m.noteId ? (
        <>
          {day(head, m.lines)}
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Note: ${m.text}`}
            onPress={() => router.push(`/note/${m.noteId}` as Href)}
            style={({ pressed }) => [styles.press, shrink(pressed)]}
          >
            {quote}
          </Pressable>
          {lines}
        </>
      ) : (
        day(
          <>
            {head}
            {quote}
            {lines}
          </>,
          [m.about, m.text, ...m.lines],
        )
      )}
    </View>
  );
}

export function OnThisDayCard({ todayKey }: { todayKey: string }) {
  const { habits, journalQuestions } = useSharedSettings();
  const tasks = useTasks();
  const memories = useIndex((ix) =>
    memoriesOf(todayKey, {
      days: (key) => ix.byPath(dayPath(key))?.fields ?? null,
      habits,
      questions: journalQuestions,
      notes: ix
        .inFolder('notes')
        .filter((e) => e.fields.archived !== true && e.fields.conflictOf == null)
        .map((e) => ({ localId: e.localId, body: e.body, created: String(e.fields.created ?? '') })),
      tasks,
    }),
  );
  if (!memories.length) return null;
  return (
    <Card title="On this day" testID="on-this-day">
      {memories.map((m, i) => (
        <Row key={m.key} m={m} first={i === 0} />
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 10, gap: 4 },
  press: { gap: 4, minHeight: 28 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  quote: { borderLeftWidth: 3, paddingLeft: 11 },
});
