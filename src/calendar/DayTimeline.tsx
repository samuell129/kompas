// A day's timed events and tasks on an hour grid (07:00–21:00, grown to fit), side by side when they
// overlap, with a red "now" line on today (spec 8.3 and 8.10).
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { dayKey } from '../days/dates';
import { withAlpha } from '../ui/controls';
import { useTheme } from '../ui/useTheme';
import type { CalEvent } from './event';
import { hourRange, overlapColumns, type DayItem } from './layout';
import { STRIP, tintFill } from './tint';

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
  hourHeight = HOUR_H,
  highlight = false,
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
  /** Pixels per hour (the week view is taller). */
  hourHeight?: number;
  /** Shade the whole column (today in the week view). */
  highlight?: boolean;
}) {
  const HOUR = hourHeight;
  const t = useTheme();
  const timed = items.filter((i) => i.time !== null);
  const events = asEvents(day, items);
  const { from, to } = range ?? hourRange(events, day);
  const byKey = new Map(timed.map((i) => [`${i.kind}:${i.calendarId ?? ''}:${i.id}`, i]));
  const placed = overlapColumns(events);
  const top = (hhmm: string) => ((mins(hhmm) - from * 60) / 60) * HOUR;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const showNow = day === dayKey(now) && nowMin >= from * 60 && nowMin <= to * 60;

  return (
    <View testID={testID} style={{ height: (to - from) * HOUR + 8 }}>
      {highlight && (
        <View
          testID={`${testID}-today`}
          style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(t.fill, t.dark ? 0.14 : 0.1), borderRadius: 8 }]}
        />
      )}
      {Array.from({ length: to - from + 1 }, (_, k) => (
        <View key={k} style={[styles.hour, { top: k * HOUR, borderColor: t.line }]}>
          {labels && <Text style={[styles.label, { color: t.mute }]}>{`${String(from + k).padStart(2, '0')}:00`}</Text>}
        </View>
      ))}
      <View style={[StyleSheet.absoluteFill, { left: labels ? LABEL_W : 0 }]}>
        {placed.map(({ event, col, cols }) => {
          const item = byKey.get(event.id)!;
          const y = top(event.start.slice(11, 16));
          const h = Math.max(top(event.end.slice(11, 16)) - y, 22);
          const c = item.kind === 'event' ? (item.color ?? t.fill) : t.mute;
          const end = event.end.slice(11, 16);
          const second = [`${item.time}${end !== item.time ? `–${end}` : ''}`, item.event?.location].filter(Boolean).join(' · ');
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
                  backgroundColor: item.kind === 'event' ? tintFill(c, t.dark) : t.glass2,
                  borderLeftColor: c,
                },
              ]}
            >
              <Text numberOfLines={h > 50 ? 2 : 1} style={{ color: t.ink, fontSize: 12, fontWeight: '700' }}>
                {item.title}
              </Text>
              {h > 34 && (
                <Text numberOfLines={1} style={{ color: t.mute, fontSize: 10 }}>
                  {second}
                </Text>
              )}
            </Pressable>
          );
        })}
        {showNow && (
          <View testID="now-line" style={[styles.now, { top: ((nowMin - from * 60) / 60) * HOUR, backgroundColor: t.danger }]}>
            <View style={[styles.nowDot, { backgroundColor: t.danger }]} />
          </View>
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
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderLeftWidth: STRIP,
    marginHorizontal: 2,
    overflow: 'hidden',
  },
  now: { position: 'absolute', left: 0, right: 0, height: 2 },
  nowDot: { position: 'absolute', left: -4, top: -3, width: 8, height: 8, borderRadius: 4 },
});
