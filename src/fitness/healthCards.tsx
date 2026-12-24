// The Health & Fitness hub's cards (spec 8.11): Workouts, Recent workouts, a metric card for Weight,
// Sleep and Steps, Routines, the next 30 days of training events, and the notes Sections.
import { GlassCard } from '../ui/glass';
import { SECTION_HEADING } from '../ui/heading';
import { NavRow, RowGroup } from '../ui/Rows';
import { TextButton } from '../ui/SectionTitle';
import { WeekDots } from '../ui/WeekDots';
import { HEALTH_SECTIONS } from './healthSections';
import type { Href } from 'expo-router';
import { areaOfCalendar, calendarAreaColor } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { EventRow, MAX_EVENTS } from '../areas/hubParts';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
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
import { TrendLine } from './TrendLine';
import { saveOrTell } from '../ui/notice';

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
  const toggle = (d: string) =>
    void saveOrTell('Workout not saved', () => days.update(d, (f) => withField(f, habitKey(WORKOUT_HABIT), !isDone(f, WORKOUT_HABIT))), {
      key: `day:${d}`,
    });
  return (
    <Card title="Workouts" foldKey="health.workouts">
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
        <WeekDots
          testID="workout-ring"
          days={Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => ({
            key: d,
            short: weekday2(d),
            label: `Work out on ${longDay(d)}`,
            done: isDone(byKey.get(d) ?? null, WORKOUT_HABIT),
          }))}
          today={today}
          color={color}
          onToggle={(d) => toggle(d.key)}
        />
      </View>
    </Card>
  );
}

/** The last workouts, each opening its day, and the way to the routines. */
export function RecentWorkoutsCard({
  rows,
  routines,
  onOpen,
}: {
  rows: { day: string; routine?: string; notes?: string }[];
  routines: number;
  onOpen: (href: Href) => void;
}) {
  return (
    <RowGroup title="Recent workouts" foldKey="health.recent">
      {rows.length === 0 && <Quiet text="No workouts yet." />}
      {rows.map((r) => (
        <NavRow
          key={r.day}
          title={r.routine ?? 'Workout'}
          sub={[longDay(r.day), r.notes].filter(Boolean).join(', ')}
          onPress={() => onOpen(`/day/${r.day}` as Href)}
        />
      ))}
      <NavRow title="Routines" value={routines ? String(routines) : 'None yet'} onPress={() => onOpen('/routines' as Href)} />
    </RowGroup>
  );
}

function Quiet({ text }: { text: string }) {
  const t = useTheme();
  return <Text style={[styles.quiet, { color: t.mute }]}>{text}</Text>;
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
  // Shown, not typed: thousands may stand apart.
  const seenAs = (v: number | null) => show(v).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
  const unit = m.digits ? `\u00a0${m.unit}` : '';
  const change = summary.change;
  const dayOf = (i: number) => addDays(today, i - (summary.bars.length - 1));
  const firstDay = parseKey(dayOf(0)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const touched = picked >= 0 ? (summary.bars[picked] ?? null) : null; // null too when the day has just been cleared
  const latest = touched ?? summary.latest;
  const when = touched === null ? 'latest' : dayOf(picked) === today ? 'today' : short(dayOf(picked));
  return (
    <GlassCard style={{ gap: t.space.sm }}>
      <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
        {m.title}
      </Text>
      <View style={{ gap: t.space.md }}>
        {/* Phase 5: numbers only once there is something to count; no rows of "–". */}
        {summary.latest === null && (
          <Text style={[t.type.small, { color: t.mute }]}>Your average and the last 14 days show here after the first entry.</Text>
        )}
        {summary.latest !== null && (
          <View style={[styles.wrap, { gap: t.space.sm }]}>
            <StatBox value={`${seenAs(latest)}${unit}`} label={when} a11y={`${m.title}, ${when}: ${show(latest)} ${m.unit}`} />
            <StatBox
              value={seenAs(summary.avg7)}
              label="7-day average"
              a11y={`${m.title}, 7-day average: ${show(summary.avg7)} ${m.unit}`}
            />
            <StatBox
              value={change === null ? '–' : `${change > 0 ? '+' : change < 0 ? '−' : ''}${seenAs(Math.abs(change))}`}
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
            first={firstDay}
          />
        )}
        {present.length > 0 && field === 'steps' && (
          <View>
            <View accessible accessibilityLabel={`${m.title}, last 14 days`} style={[styles.bars, { gap: 3 }]}>
              {summary.bars.map((b, i) => (
                <View key={i} style={styles.barSlot}>
                  {b !== null && <View style={[styles.bar, { height: `${height(b)}%`, backgroundColor: i === 13 ? t.fill : t.mute }]} />}
                </View>
              ))}
            </View>
            <View style={styles.ends}>
              <Text style={[styles.end, { color: t.mute }]}>{firstDay}</Text>
              <Text style={[styles.end, { color: t.mute }]}>Today</Text>
            </View>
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
    </GlassCard>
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
    <RowGroup
      title="Next 30 days"
      foldKey="health.events"
      testID="health-events"
      right={
        n ? (
          <Text accessibilityLabel={`${n} training ${n === 1 ? 'event' : 'events'}`} style={[t.type.small, { color: t.onWall2 }]}>
            {String(n)}
          </Text>
        ) : undefined
      }
    >
      {note && <Quiet text={note} />}
      {!note && n === 0 && <Quiet text="No training in the calendar" />}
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
      {n > MAX_EVENTS && <TextButton label={`+${n - MAX_EVENTS} more in the calendar`} onPress={() => onOpen('/calendar' as Href)} />}
    </RowGroup>
  );
}

/** The notes sections of the Health collection (spec 8.11); a note belongs by its collection and section fields. */
export { HEALTH_SECTIONS } from './healthSections';

export function SectionsCard({ counts, onOpen }: { counts: Record<string, number>; onOpen: (href: Href) => void }) {
  return (
    <RowGroup title="Sections" foldKey="health.sections">
      {HEALTH_SECTIONS.map((x) => {
        const n = counts[x.id] ?? 0;
        return (
          <NavRow
            key={x.id}
            picture={x.picture}
            title={x.label}
            value={n ? `${n} ${n === 1 ? 'note' : 'notes'}` : 'Empty'}
            onPress={() => onOpen(`/section/${x.id}` as Href)}
          />
        );
      })}
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  row: { flexDirection: 'row', alignItems: 'center' },
  quiet: { fontSize: 16, lineHeight: 22, paddingVertical: 10 },
  // As high as the line of Weight and Sleep beside it.
  bars: { flexDirection: 'row', alignItems: 'flex-end', height: 112 },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
  end: { fontSize: 11, lineHeight: 16 },
  barSlot: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { borderRadius: 2 },
});
