// An area's Goals card (owner's mockups 2026-12-14): this year's active goals, a "New goal" link on the
// right, and when there are none "No goals for <year> yet. Start in Goals."
import type { Href } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { goalsOfYear } from '../goals/goal';
import { GoalCard, NewGoal, useGoals } from '../goals/GoalsScreen';
import { Card } from '../ui/Card';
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
      style={{ flex: 1 }}
      right={
        !adding ? (
          <Pressable accessibilityRole="button" accessibilityLabel="New goal" hitSlop={6} onPress={() => setAdding(true)}>
            <Text style={{ color: t.link, fontSize: 15, fontWeight: '600' }}>+ Goal</Text>
          </Pressable>
        ) : undefined
      }
    >
      <View style={{ gap: t.space.sm }}>
        {goals.length === 0 && !adding && (
          <Text style={{ color: t.mute, fontSize: 15 }}>
            {`No goals for ${year} yet. Start in `}
            <Text accessibilityRole="link" style={{ color: t.link }} onPress={() => onOpen(`/goals?area=${area}` as Href)}>
              Goals
            </Text>
            .
          </Text>
        )}
        {goals.slice(0, 5).map((g) => (
          <GoalCard key={g.id} goal={g} now={now} onOpen={() => onOpen(`/goal/${g.id}` as Href)} />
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
