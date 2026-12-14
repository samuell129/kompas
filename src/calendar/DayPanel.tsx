// One day under or beside the calendar (spec 8.10): its events, a timeline with "now", the tasks
// without a time, and the day's habit ring.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useDayFields } from '../days/useDay';
import { useSharedSettings } from '../settings/useSharedSettings';
import { TaskRow } from '../tasks/TaskRow';
import { Button } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { HabitRing } from '../ui/HabitRing';
import { useTheme } from '../ui/useTheme';
import { DayTimeline } from './DayTimeline';
import { holidayOn } from './holidays';
import type { DayItem } from './layout';

export const longDay = (day: string) =>
  new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

export function DayPanel({
  day,
  items,
  now,
  onOpen,
  onAddTask,
  onNewEvent,
  areaName,
}: {
  day: string;
  items: DayItem[];
  now: Date;
  onOpen: (item: DayItem) => void;
  onAddTask: (day: string) => void;
  onNewEvent: (day: string) => void;
  /** The area a calendar belongs to, by name; undefined when it has none. */
  areaName?: (calendarId: string) => string | undefined;
}) {
  const t = useTheme();
  const { habits } = useSharedSettings();
  const fields = useDayFields(day);
  const holiday = holidayOn(day);
  const events = items.filter((i) => i.kind === 'event');
  const untimed = items.filter((i) => i.kind === 'task' && i.time === null);

  return (
    <GlassCard testID="day-panel" style={{ gap: t.space.sm }}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={[t.type.section, { color: t.ink }]}>
            {longDay(day)}
          </Text>
          {holiday && <Text style={{ color: t.mute }}>{holiday}</Text>}
        </View>
        <View testID="day-ring">
          <HabitRing habits={habits} fields={fields} size={44} stroke={5} />
        </View>
      </View>
      <View style={styles.buttons}>
        <Button label="New event" variant="secondary" onPress={() => onNewEvent(day)} />
        <Button label="New task" variant="secondary" onPress={() => onAddTask(day)} />
      </View>

      {events.length === 0 ? (
        <Text style={{ color: t.mute }}>No events</Text>
      ) : (
        events.map((e) => (
          <Pressable key={`${e.calendarId}/${e.id}`} accessibilityRole="button" onPress={() => onOpen(e)} style={styles.event}>
            <View style={[styles.swatch, { backgroundColor: e.color ?? t.fill }]} />
            <Text style={{ color: t.mute, width: 84 }}>{e.time ? `${e.time}–${e.end ?? ''}` : 'All day'}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.ink }}>{e.title}</Text>
              {/* The area in words too, not only the swatch's colour (Apple: more than colour alone). */}
              {areaName?.(e.calendarId ?? '') && <Text style={[t.type.small, { color: t.mute }]}>{areaName(e.calendarId ?? '')}</Text>}
            </View>
          </Pressable>
        ))
      )}

      <DayTimeline day={day} items={items} now={now} onOpen={onOpen} />

      {untimed.length > 0 && (
        <View style={{ gap: 2 }}>
          <Text style={[t.type.small, { color: t.mute, fontWeight: '600' }]}>Tasks without a time</Text>
          {untimed.map((i) => (
            <TaskRow key={i.id} task={i.task!} now={now} onOpen={() => onOpen(i)} />
          ))}
        </View>
      )}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  buttons: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  event: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  swatch: { width: 10, height: 10, borderRadius: 5 },
});
