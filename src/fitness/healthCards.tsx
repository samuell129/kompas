// The Health & Fitness hub's cards (spec 8.11): Workouts, Recent workouts, a metric card for Weight,
// Sleep and Steps, Routines, the next 30 days of training events, and the notes Sections.
import { SectionTiles } from '../god/godUi';
import { HEALTH_SECTIONS } from './healthSections';
import type { Href } from 'expo-router';
import { areaOfCalendar, calendarAreaColor } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { EventRow, MAX_EVENTS } from '../areas/hubParts';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { longDay } from '../calendar/DayPanel';
import { eventDays, type CalEvent } from '../calendar/event';
import { addDays, parseKey } from '../days/dates';
import { habitKey, isDone, withField, type DayFields } from '../days/dayFields';
import { useDays } from '../notes/NotesContext';
import { StatBox } from '../areas/hubTiles';
import { Card } from '../ui/Card';
import { TextField } from '../ui/controls';
import { useTheme } from '../ui/useTheme';
import { WORKOUT_HABIT, type Metric } from './fitnessStats';
import { routineDetails } from './RoutinesScreen';
import type { Routine } from './routine';
import { TrendLine } from './TrendLine';
import { saveOrTell } from '../ui/notice';
import { rowPress } from '../ui/press';

const short = (d: string) => parseKey(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const weekday2 = (d: string) => parseKey(d).toLocaleDateString('en-GB', { weekday: 'short' }).slice(0, 2);

export function WorkoutsCard({
  stats,
  goal,
  byKey,
  today,
  color,
}: {
  stats: { week: number; month: number; d30: number; streak: number };
  goal: number;
  byKey: Map<string, DayFields>;
  today: string;
  color: string;
}) {
  const t = useTheme();
  const days = useDays();
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const toggle = (d: string) =>
    void saveOrTell('Workout not saved', () => days.update(d, (f) => withField(f, habitKey(WORKOUT_HABIT), !isDone(f, WORKOUT_HABIT))), {
      key: `day:${d}`,
    });
  return (
    <Card title="Workouts" foldKey="health.workouts" style={{ flex: 1 }}>
      <View style={{ gap: t.space.md }}>
        <View style={[styles.wrap, { gap: t.space.sm }]}>
          <StatBox
            value={goal > 0 ? `${stats.week} / ${goal}` : String(stats.week)}
            label="this week"
            a11y={`This week: ${stats.week}${goal > 0 ? ` of ${goal}` : ''}`}
          />
          <StatBox value={String(stats.month)} label="this month" />
          <StatBox value={String(stats.d30)} label="last 30 days" />
          <StatBox value={String(stats.streak)} label="day streak" />
        </View>
        {goal > 0 && (
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="Weekly goal"
            accessibilityValue={{ min: 0, max: goal, now: Math.min(stats.week, goal) }}
            style={[styles.track, { backgroundColor: t.line }]}
          >
            <View style={[styles.fillBar, { backgroundColor: color, width: `${Math.min(100, (stats.week / goal) * 100)}%` }]} />
          </View>
        )}
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          {last7.map((d) => {
            const done = isDone(byKey.get(d) ?? null, WORKOUT_HABIT);
            return (
              <Pressable
                key={d}
                testID={`workout-ring-${d}`}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: done }}
                accessibilityLabel={`Work out on ${longDay(d)}`}
                onPress={() => toggle(d)}
                hitSlop={4}
                style={{ alignItems: 'center', gap: 4, flex: 1, minWidth: 0, maxWidth: 48, paddingHorizontal: 1 }}
              >
                <Text style={[t.type.small, { color: d === today ? t.ink : t.mute, fontWeight: d === today ? '700' : '400' }]}>
                  {weekday2(d)}
                </Text>
                <View style={[styles.ring, { borderColor: done ? color : t.line, backgroundColor: done ? color : 'transparent' }]}>
                  {done && <Text style={styles.tick}>✓</Text>}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </Card>
  );
}

export function RecentWorkoutsCard({ rows }: { rows: { day: string; routine?: string; notes?: string }[] }) {
  const t = useTheme();
  return (
    <Card title="Recent workouts" foldKey="health.recent" style={{ flex: 1 }}>
      {rows.length === 0 ? (
        <Text style={[t.type.body, { color: t.mute }]}>No workouts yet.</Text>
      ) : (
        rows.map((r) => (
          <View key={r.day} style={[styles.line, { borderBottomColor: t.line, gap: t.space.md }]}>
            <Text style={[t.type.small, styles.nums, { color: t.mute, width: 92 }]}>{short(r.day)}</Text>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={[t.type.body, { color: t.ink }]}>
                {r.routine ?? 'Workout'}
              </Text>
              {!!r.notes && (
                <Text numberOfLines={1} style={[t.type.small, { color: t.mute }]}>
                  {r.notes}
                </Text>
              )}
            </View>
          </View>
        ))
      )}
    </Card>
  );
}

const METRICS: Record<Metric, { title: string; unit: string; digits: number }> = {
  weight: { title: 'Weight', unit: 'kg', digits: 1 },
  sleep: { title: 'Sleep', unit: 'h', digits: 1 },
  steps: { title: 'Steps', unit: 'steps', digits: 0 },
};

const fmt = (v: number, digits: number) =>
  digits ? String(Math.round(v * 10 ** digits) / 10 ** digits).replace('.', ',') : String(Math.round(v)); // no grouping: a comma would read back as a decimal

/**
 * Latest, 7-day average, change from the week before, the last 14 days, and a Today field. Weight and sleep are a
 * line you slide over to read a day; steps are bars, each day being a total of its own.
 */
export function MetricCard({
  field,
  summary,
  todayValue,
  today,
}: {
  field: Metric;
  summary: { latest: number | null; avg7: number | null; change: number | null; bars: (number | null)[] };
  todayValue: number | null;
  today: string;
}) {
  const t = useTheme();
  const days = useDays();
  const m = METRICS[field];
  const [text, setText] = useState(todayValue === null ? '' : fmt(todayValue, m.digits));
  const [seen, setSeen] = useState(todayValue);
  const [picked, setPicked] = useState(-1);
  if (todayValue !== seen) {
    setSeen(todayValue);
    setText(todayValue === null ? '' : fmt(todayValue, m.digits));
  }
  const commit = () => {
    if (text === (todayValue === null ? '' : fmt(todayValue, m.digits))) return; // left without a change
    // A decimal comma for weight and sleep; for steps a comma, point or space only groups thousands.
    const clean = m.digits ? text.trim().replace(/\s/g, '').replace(',', '.') : text.replace(/[\s,.]/g, '');
    const value = clean === '' ? null : Number(clean);
    if (value !== null && (!Number.isFinite(value) || value < 0)) {
      setText(todayValue === null ? '' : fmt(todayValue, m.digits));
      return;
    }
    if (value === todayValue) return;
    void saveOrTell(
      `${field.charAt(0).toUpperCase()}${field.slice(1)} not saved`,
      () => days.update(today, (f) => withField(f, field, value)),
      {
        key: `day:${today}`,
      },
    );
  };
  const present = summary.bars.filter((b): b is number => b !== null);
  const lo = present.length ? Math.min(...present) : 0;
  const hi = present.length ? Math.max(...present) : 0;
  const height = (v: number) => (hi === lo ? 60 : 20 + (80 * (v - lo)) / (hi - lo));
  const show = (v: number | null) => (v === null ? '–' : fmt(v, m.digits));
  const change = summary.change;
  const dayOf = (i: number) => addDays(today, i - (summary.bars.length - 1));
  const touched = picked >= 0 ? (summary.bars[picked] ?? null) : null; // null too when the day has just been cleared
  const latest = touched ?? summary.latest;
  const when = touched === null ? 'latest' : dayOf(picked) === today ? 'today' : short(dayOf(picked));
  return (
    <Card title={m.title} foldKey={`health.${field}`} style={{ flex: 1 }}>
      <View style={{ gap: t.space.md }}>
        {/* Phase 5: numbers only once there is something to count; no rows of "–". */}
        {summary.latest === null && (
          <Text style={[t.type.small, { color: t.mute }]}>Your average and the last 14 days show here after the first entry.</Text>
        )}
        {summary.latest !== null && (
          <View style={[styles.wrap, { gap: t.space.sm }]}>
            <StatBox
              value={show(latest)}
              label={`${when}, ${m.unit}`}
              a11y={`${m.title}, ${when}: ${show(latest)} ${m.unit}`}
            />
            <StatBox value={show(summary.avg7)} label="7-day average" a11y={`${m.title}, 7-day average: ${show(summary.avg7)} ${m.unit}`} />
            <StatBox
              value={change === null ? '–' : `${change > 0 ? '↑' : change < 0 ? '↓' : ''}${fmt(Math.abs(change), m.digits)}`}
              label="from last week"
              a11y={`${m.title}, change from last week: ${change === null ? 'none' : `${change > 0 ? 'up' : change < 0 ? 'down' : ''} ${fmt(Math.abs(change), m.digits)}`}`}
            />
          </View>
        )}
        {summary.latest !== null && !present.length && (
          <Text style={[t.type.small, { color: t.mute }]}>No entries in the last 14 days.</Text>
        )}
        {present.length > 0 && field !== 'steps' && (
          <TrendLine
            label={`${m.title}, last 14 days`}
            values={summary.bars}
            picked={touched === null ? -1 : picked}
            onPick={setPicked}
            valueText={`${when}: ${show(latest)} ${m.unit}`}
            show={show}
            first={parseKey(dayOf(0)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
          />
        )}
        {present.length > 0 && field === 'steps' && (
          <View accessible accessibilityLabel={`${m.title}, last 14 days`} style={[styles.bars, { gap: 3 }]}>
            {summary.bars.map((b, i) => (
              <View key={i} style={styles.barSlot}>
                {b !== null && <View style={[styles.bar, { height: `${height(b)}%`, backgroundColor: i === 13 ? t.fill : t.mute }]} />}
              </View>
            ))}
          </View>
        )}
        <View style={[styles.row, { gap: t.space.sm }]}>
          <Text style={[t.type.small, { color: t.mute }]}>Today</Text>
          <TextField
            accessibilityLabel={`${m.title} today`}
            placeholder={m.unit}
            value={text}
            onChangeText={setText}
            onBlur={commit}
            onSubmitEditing={commit}
            keyboardType={m.digits ? 'decimal-pad' : 'number-pad'}
            containerStyle={{ flex: 1 }}
          />
        </View>
      </View>
    </Card>
  );
}

export function RoutinesCard({
  routines,
  timesDone,
  onOpen,
}: {
  routines: Routine[];
  timesDone: (id: string) => number;
  onOpen: (href: Href) => void;
}) {
  const t = useTheme();
  return (
    <Card title="Routines" foldKey="health.routines" style={{ flex: 1 }}>
      {routines.length === 0 && <Text style={[t.type.body, { color: t.mute }]}>No routines yet.</Text>}
      {routines.slice(0, 6).map((r) => {
        const details = routineDetails(r);
        return (
          <Pressable
            key={r.id}
            accessibilityRole="link"
            accessibilityLabel={`${r.name}${details ? `, ${details}` : ''}, done ${timesDone(r.id)} times`}
            onPress={() => onOpen(`/routine/${r.id}` as Href)}
            style={({ pressed }) => [styles.line, { borderBottomColor: t.line, gap: t.space.md }, rowPress(pressed)]}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={[t.type.body, { color: t.ink }]}>
                {r.name}
              </Text>
              {!!details && <Text style={[t.type.small, { color: t.mute }]}>{details}</Text>}
            </View>
            <Text style={[t.type.small, styles.nums, { color: t.mute }]}>{`${timesDone(r.id)}× done`}</Text>
          </Pressable>
        );
      })}
      <Text accessibilityRole="link" onPress={() => onOpen('/routines' as Href)} style={[t.type.body, styles.more, { color: t.link }]}>
        All routines
      </Text>
    </Card>
  );
}

export function TrainingEventsCard({
  events,
  today,
  note,
  onOpen,
}: {
  events: CalEvent[];
  today: string;
  note: string | null;
  onOpen: (href: Href) => void;
}) {
  const t = useTheme();
  const settings = useSharedSettings();
  const rows = events.map((e) => ({ e, d: eventDays(e).find((d) => d >= today) ?? today }));
  const n = rows.length;
  // The same look as Personal's Next 7 days (owner, 2026-12-16).
  return (
    <Card
      title="Next 30 days"
      foldKey="health.events"
      style={{ flex: 1 }}
      right={
        n ? (
          <Text accessibilityLabel={`${n} training ${n === 1 ? 'event' : 'events'}`} style={[t.type.small, { color: t.mute }]}>
            {String(n)}
          </Text>
        ) : undefined
      }
    >
      <View testID="health-events" style={{ gap: 6 }}>
        {note && <Text style={[t.type.small, { color: t.mute }]}>{note}</Text>}
        {!note && n === 0 && <Text style={[t.type.small, { color: t.mute }]}>No training in the calendar</Text>}
        {rows.slice(0, MAX_EVENTS).map(({ e, d }) => (
          <EventRow
            key={`${e.calendarId}/${e.id}`}
            e={e}
            d={d}
            color={calendarAreaColor(areaOfCalendar(settings, e.calendarId)) ?? e.color ?? t.fill}
            day={d === today ? 'today' : short(d)}
            onOpen={onOpen}
          />
        ))}
        {n > MAX_EVENTS && (
          <Text
            accessibilityRole="link"
            onPress={() => onOpen('/calendar' as Href)}
            style={[t.type.body, { color: t.link, fontWeight: '600', marginTop: 4 }]}
          >
            {`+${n - MAX_EVENTS} more in the calendar`}
          </Text>
        )}
      </View>
    </Card>
  );
}

/** The notes sections of the Health collection (spec 8.11); a note belongs by its collection and section fields. */
export { HEALTH_SECTIONS } from './healthSections';

export function SectionsCard({ counts, onOpen }: { counts: Record<string, number>; onOpen: (href: Href) => void }) {
  // God's section tiles (owner, 20 Dec): the picture left, the name and its count beside it.
  const tiles = HEALTH_SECTIONS.map((s) => {
    const n = counts[s.id] ?? 0;
    return { label: s.label, picture: s.picture, sub: `${n} ${n === 1 ? 'note' : 'notes'}`, href: `/section/${s.id}` };
  });
  return (
    <Card title="Sections" foldKey="health.sections">
      <SectionTiles tiles={tiles} onOpen={onOpen} />
    </Card>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  row: { flexDirection: 'row', alignItems: 'center' },
  nums: { fontVariant: ['tabular-nums'] },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fillBar: { height: 6, borderRadius: 3 },
  ring: { width: '100%', maxWidth: 32, aspectRatio: 1, borderRadius: 16, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  tick: { color: '#ffffff', fontSize: 15, fontWeight: '700' },
  line: { flexDirection: 'row', alignItems: 'center', minHeight: 44, borderBottomWidth: StyleSheet.hairlineWidth },
  more: { fontWeight: '600', marginTop: 8 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', height: 56 },
  barSlot: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { borderRadius: 2 },
});
