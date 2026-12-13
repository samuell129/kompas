// The week review's own part (spec 8.16): a habits × 7 days grid (a tick when done, an empty circle
// when not, "–" for a day with no file or not started), the week's percent, its tasks and events.
import type { Href } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { longDay } from '../calendar/DayPanel';
import { parseKey } from '../days/dates';
import { activeHabits, dayStarted, isDone } from '../days/dayFields';
import { daysByKey, periodPercent } from '../days/habitStats';
import { useIndex } from '../data/useIndex';
import { useSharedSettings } from '../settings/useSharedSettings';
import { Card } from '../ui/Card';
import { TickCircle } from '../ui/HabitRows';
import { useTheme } from '../ui/useTheme';
import type { Period } from './period';
import { Span } from '../ui/CardGrid';
import { Overview, PeriodEvents, PeriodTasks } from './ReviewParts';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function WeekBody({ period: p, onOpen }: { period: Period; onOpen: (href: Href) => void }) {
  const t = useTheme();
  const { habits: all } = useSharedSettings();
  const habits = activeHabits(all);
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const percent = periodPercent(p.days, byKey, all);
  const started = p.days.filter((d) => dayStarted(byKey.get(d) ?? null)).length;

  return (
    <>
      <Span s={8}>
        <Card title="Habits" right={<Text style={[t.type.small, { color: t.mute }]}>{`${started} of 7 days started`}</Text>}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View>
              <View style={styles.row}>
                <View style={styles.name} />
                {p.days.map((d, i) => (
                  <Text key={d} style={[styles.cell, t.type.small, { color: t.mute }]}>{`${WEEKDAYS[i]} ${parseKey(d).getDate()}`}</Text>
                ))}
              </View>
              {habits.map((h) => (
                <View key={h.id} style={styles.row}>
                  <Text numberOfLines={1} style={[styles.name, t.type.small, { color: t.ink }]}>{`${h.icon} ${h.name}`}</Text>
                  {p.days.map((d) => {
                    const fields = byKey.get(d) ?? null;
                    const on = dayStarted(fields);
                    const done = isDone(fields, h.id);
                    return (
                      <View
                        key={d}
                        accessible
                        accessibilityLabel={`${h.name}, ${longDay(d)}: ${!on ? 'no day file' : done ? 'done' : 'not done'}`}
                        style={styles.cell}
                      >
                        {on ? <TickCircle color={h.color} checked={done} size={20} /> : <Text style={{ color: t.mute }}>–</Text>}
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
          </ScrollView>
        </Card>
      </Span>
      <Span s={4}>
        <Overview period={p} percent={percent} />
      </Span>
      <Span s={6}>
        <PeriodTasks period={p} onOpen={onOpen} />
      </Span>
      <Span s={6}>
        <PeriodEvents period={p} onOpen={onOpen} />
      </Span>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  name: { width: 150, paddingRight: 8 },
  cell: { width: 52, height: 36, alignItems: 'center', justifyContent: 'center', textAlign: 'center' },
});
