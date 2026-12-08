// A day's timed events and tasks on an hour grid (07:00–21:00, grown to fit), side by side when they
// overlap, with a red "now" line on today (spec 8.3 and 8.10).
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { dayKey } from '../days/dates';
import { useTheme } from '../ui/useTheme';
import type { CalEvent } from './event';
import { hourRange, overlapColumns, type DayItem } from './layout';

export const HOUR_H = 40;
export const LABEL_W = 44;

const mins = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** A day's timed items as events, for the shared layout helpers. */
function asEvents(day: string, items: DayItem[]): CalEvent[] {
  return items
    .filter((i) => i.time !== null)
    .map((i) => ({
      id: `${i.kind}:${i.calendarId ?? ''}:${i.id}`,
      calendarId: i.calendarId ?? '',
      title: i.title,
      start: `${day} ${i.time}`,
      end: `${day} ${i.end && i.end > i.time! ? i.end : i.time}`,
      allDay: false,
    }));
}

/** The hours a day's timeline needs for these items (07:00–21:00, grown to fit). */
export const timelineRange = (day: string, items: DayItem[]) => hourRange(asEvents(day, items), day);

export function DayTimeline({
  day,
  items,
  now,
  onOpen,
  range,
  labels = true,
  testID = 'day-timeline',
}: {
  day: string;
  items: DayItem[];
  now: Date;
  onOpen: (item: DayItem) => void;
  /** A shared range (the week view's columns line up); default: this day's own. */
  range?: { from: number; to: number };
  /** Hour labels on the left; off for the week view's columns. */
  labels?: boolean;
  testID?: string;
}) {
  const t = useTheme();
  const timed = items.filter((i) => i.time !== null);
  const events = asEvents(day, items);
  const { from, to } = range ?? hourRange(events, day);
  const byKey = new Map(timed.map((i) => [`${i.kind}:${i.calendarId ?? ''}:${i.id}`, i]));
  const placed = overlapColumns(events);
  const top = (hhmm: string) => ((mins(hhmm) - from * 60) / 60) * HOUR_H;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const showNow = day === dayKey(now) && nowMin >= from * 60 && nowMin <= to * 60;

  return (
    <View testID={testID} style={{ height: (to - from) * HOUR_H + 8 }}>
      {Array.from({ length: to - from + 1 }, (_, k) => (
        <View key={k} style={[styles.hour, { top: k * HOUR_H, borderColor: t.line }]}>
          {labels && <Text style={[styles.label, { color: t.mute }]}>{`${String(from + k).padStart(2, '0')}:00`}</Text>}
        </View>
      ))}
      <View style={[StyleSheet.absoluteFill, { left: labels ? LABEL_W : 0 }]}>
        {placed.map(({ event, col, cols }) => {
          const item = byKey.get(event.id)!;
          const y = top(event.start.slice(11, 16));
          const h = Math.max(top(event.end.slice(11, 16)) - y, 20);
          return (
            <Pressable
              key={event.id}
              accessibilityRole="button"
              accessibilityLabel={`${item.title}, ${item.time}`}
              onPress={() => onOpen(item)}
              style={[
                styles.block,
                {
                  top: y,
                  height: h,
                  left: `${(col / cols) * 100}%`,
                  width: `${100 / cols}%`,
                  backgroundColor: item.kind === 'event' ? (item.color ?? t.fill) : t.glass2,
                  borderColor: t.line,
                },
              ]}
            >
              <Text numberOfLines={1} style={{ color: item.kind === 'event' ? '#ffffff' : t.ink, fontSize: 12, fontWeight: '600' }}>
                {item.title}
              </Text>
            </Pressable>
          );
        })}
        {showNow && (
          <View testID="now-line" style={[styles.now, { top: ((nowMin - from * 60) / 60) * HOUR_H, backgroundColor: t.danger }]} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hour: { position: 'absolute', left: 0, right: 0, borderTopWidth: StyleSheet.hairlineWidth },
  label: { width: LABEL_W, fontSize: 11, marginTop: -7 },
  block: {
    position: 'absolute',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  now: { position: 'absolute', left: 0, right: 0, height: 2 },
});
