// An area's Goals (owner's mockups 2026-12-14): this year's active goals with a bar each, a "New goal" link on the
// right, and when there are none "No goals for <year> yet. Start in Goals."
import type { Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { goalProgress, goalsOfYear } from '../goals/goal';
import { NewGoal, useGoals } from '../goals/GoalsScreen';
import { whenLabel } from '../tasks/TaskRow';
import { Card } from '../ui/Card';
import { rowPress } from '../ui/press';
import { TextButton } from '../ui/SectionTitle';
import { useTheme } from '../ui/useTheme';

export function AreaGoals({ area, now, onOpen }: { area: string; now: Date; onOpen: (href: Href) => void }) {
  const t = useTheme();
  const year = now.getFullYear();
  const goals = goalsOfYear(useGoals(), year, area).filter((g) => g.status === 'active');
  const [adding, setAdding] = useState(false);
  return (
    <Card
      title={`Goals ${year}`}
      foldKey={`${area}.goals`}
      right={!adding ? <TextButton label="New goal" onPress={() => setAdding(true)} /> : undefined}
    >
      <View style={{ gap: t.space.sm }}>
        {goals.length === 0 && !adding && (
          <Text style={{ color: t.mute, fontSize: 16 }}>
            {`No goals for ${year} yet. Start in `}
            <Text accessibilityRole="link" style={{ color: t.link }} onPress={() => onOpen(`/goals?area=${area}` as Href)}>
              Goals
            </Text>
            .
          </Text>
        )}
        {goals.slice(0, 5).map((g) => (
          <Pressable
            key={g.id}
            accessibilityRole="button"
            accessibilityLabel={`Open ${g.name}, ${goalProgress(g)} %`}
            onPress={() => onOpen(`/goal/${g.id}` as Href)}
            style={({ pressed }) => [styles.goal, rowPress(pressed)]}
          >
            <View style={styles.line}>
              <Text numberOfLines={2} style={[t.type.body, { color: t.ink, flex: 1 }]}>
                {g.name}
              </Text>
              <Text style={[t.type.body, { color: t.mute }]}>{`${goalProgress(g)} %`}</Text>
            </View>
            <View style={[styles.track, { backgroundColor: t.line }]}>
              <View style={[styles.done, { width: `${goalProgress(g)}%`, backgroundColor: t.fill }]} />
            </View>
            {g.deadline && <Text style={[t.type.small, { color: t.mute }]}>{`By ${whenLabel(g.deadline, now)}`}</Text>}
          </Pressable>
        ))}
        {adding && (
          <NewGoal
            area={area}
            year={year}
            onCancel={() => setAdding(false)}
            onCreated={(id) => {
              setAdding(false);
              onOpen(`/goal/${id}` as Href);
            }}
          />
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  goal: { gap: 6, paddingVertical: 6, minHeight: 44 },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  track: { height: 4, borderRadius: 4, overflow: 'hidden' },
  done: { height: '100%', borderRadius: 4 },
});
