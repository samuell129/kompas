// Habits (spec 8.4), after obsidian_glass views/habits.js without the 3D year: today's ring and
// ticks, a week of rings with a habit × day grid (past days can be ticked, future ones cannot),
// a month of small rings, and the year as a heat map. Percentages count started days only.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { addDays, dayKey, monthGrid, parseKey, weekDays } from '../days/dates';
import { activeHabits, dayScore, habitKey, isDone, withField, type DayFields } from '../days/dayFields';
import { daysByKey, periodPercent, shade } from '../days/habitStats';
import { useIndex } from '../data/useIndex';
import { useDays } from '../notes/NotesContext';
import type { Habit } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useTheme } from '../ui/appearance';
import { Card } from '../ui/Card';
import { withAlpha } from '../ui/controls';
import { SIDEBAR_MIN_WIDTH } from '../ui/GlassTabBar';
import { HabitRing } from '../ui/HabitRing';
import { HabitRows } from '../ui/HabitRows';
import { useNow } from '../ui/useNow';

const HEAT = '#34C759';
const HEAT_ALPHA = [0, 0.22, 0.4, 0.58, 0.76, 0.95];

const longDay = (key: string) =>
  parseKey(key).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
const short = (key: string, opts: Intl.DateTimeFormatOptions) => parseKey(key).toLocaleDateString('en-GB', opts);
const pctText = (p: number | null) => (p === null ? '–' : `${p} %`);

function NavButtons({ what, onMove, canForward = true }: { what: string; onMove: (n: number) => void; canForward?: boolean }) {
  const t = useTheme();
  const button = (label: string, glyph: string, n: number, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={() => onMove(n)}
      style={({ pressed }) => [
        styles.nav,
        { backgroundColor: t.glass2, borderColor: t.edge },
        (pressed || disabled) && { opacity: disabled ? 0.35 : 0.6 },
      ]}>
      <Text style={[styles.navGlyph, { color: t.ink }]}>{glyph}</Text>
    </Pressable>
  );
  return (
    <View style={styles.row}>
      {button(`Previous ${what}`, '‹', -1)}
      {button(`Next ${what}`, '›', 1, !canForward)}
    </View>
  );
}

function Right({ text, children }: { text: string; children?: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={[styles.row, { gap: t.space.sm }]}>
      <Text style={[t.type.small, { color: t.mute, fontWeight: '600' }]}>{text}</Text>
      {children}
    </View>
  );
}

interface Data {
  todayKey: string;
  habits: Habit[];
  byKey: Map<string, DayFields>;
  onOpenDay: (key: string) => void;
}

function WeekCard({ todayKey, habits, byKey, onOpenDay }: Data) {
  const t = useTheme();
  const days = useDays();
  const [anchor, setAnchor] = useState(todayKey);
  // Left open overnight: a card showing the old today's week follows to the new one.
  const [seen, setSeen] = useState(todayKey);
  if (seen !== todayKey) {
    setSeen(todayKey);
    if (weekDays(anchor).includes(seen)) setAnchor(todayKey);
  }
  const week = weekDays(anchor);
  const thisWeek = week.includes(todayKey);
  const active = activeHabits(habits);
  // A retired habit still shows on a week where it was ticked, so past ticks stay visible.
  const rows = habits.filter((h) => !h.retired || week.some((d) => isDone(byKey.get(d) ?? null, h.id)));
  const title = thisWeek ? 'This week' : `${short(week[0], { day: 'numeric', month: 'short' })} – ${short(week[6], { day: 'numeric', month: 'short' })}`;

  const toggle = (key: string, h: Habit, done: boolean) => {
    days.update(key, (f) => withField(f, habitKey(h.id), !done)).catch((e) => console.warn('Saving the tick failed', e));
  };

  return (
    <Card
      title={title}
      right={
        <Right text={pctText(periodPercent(week, byKey, habits))}>
          <NavButtons what="week" onMove={(n) => setAnchor(addDays(anchor, 7 * n))} />
        </Right>
      }>
      <View style={styles.weekRings}>
        {week.map((d) => {
          const fields = byKey.get(d) ?? null;
          const s = dayScore(fields, habits);
          return (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityLabel={`${longDay(d)}: ${s.done} of ${s.total}`}
              onPress={() => onOpenDay(d)}
              style={[styles.weekDay, d > todayKey && { opacity: 0.45 }]}>
              <Text style={[t.type.small, { color: d === todayKey ? t.link : t.mute, fontWeight: '600' }]}>
                {short(d, { weekday: 'short' })} {Number(d.slice(8))}
              </Text>
              <HabitRing habits={habits} fields={fields} size={40} stroke={5} />
              <Text style={[t.type.small, { color: t.ink, fontWeight: '700' }]}>
                {s.percent === null ? '–' : `${s.done}/${s.total}`}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={{ marginTop: t.space.md, gap: 2 }}>
        {rows.map((h) => {
          const count = week.filter((d) => isDone(byKey.get(d) ?? null, h.id)).length;
          return (
            <View key={h.id} style={[styles.row, { minHeight: 34 }]}>
              <Text style={[t.type.small, styles.habitName, { color: h.retired ? t.mute : t.ink }]} numberOfLines={1}>
                {h.icon} {h.name}
              </Text>
              <View style={[styles.cells, { gap: 4 }]}>
                {week.map((d) => {
                  const done = isDone(byKey.get(d) ?? null, h.id);
                  const future = d > todayKey;
                  return (
                    <Pressable
                      key={d}
                      accessibilityRole="checkbox"
                      accessibilityLabel={`${h.name}, ${longDay(d)}`}
                      accessibilityState={{ checked: done, disabled: future }}
                      disabled={future}
                      onPress={() => toggle(d, h, done)}
                      style={styles.cellHit}>
                      <View
                        style={[
                          styles.cell,
                          { borderColor: future ? t.line : h.color },
                          done && { backgroundColor: h.color },
                          future && { opacity: 0.5 },
                        ]}
                      />
                    </Pressable>
                  );
                })}
              </View>
              <Text style={[t.type.small, styles.count, { color: t.mute }]}>{`${count}/7`}</Text>
            </View>
          );
        })}
      </View>
      {active.length === 0 && <Text style={[t.type.body, { color: t.mute }]}>Add habits in Settings.</Text>}
    </Card>
  );
}

function MonthCard({ todayKey, habits, byKey, onOpenDay }: Data) {
  const t = useTheme();
  const today = parseKey(todayKey);
  const [ym, setYm] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const [seen, setSeen] = useState(todayKey);
  if (seen !== todayKey) {
    setSeen(todayKey);
    const old = parseKey(seen);
    if (ym.y === old.getFullYear() && ym.m === old.getMonth()) setYm({ y: today.getFullYear(), m: today.getMonth() });
  }
  const rows = monthGrid(ym.y, ym.m);
  const inMonth = (d: string) => parseKey(d).getMonth() === ym.m;
  const monthDays = rows.flatMap((r) => r.days).filter(inMonth);
  const isPastOrNow = ym.y < today.getFullYear() || (ym.y === today.getFullYear() && ym.m <= today.getMonth());
  const move = (n: number) => {
    const d = new Date(ym.y, ym.m + n, 1);
    setYm({ y: d.getFullYear(), m: d.getMonth() });
  };
  const title = new Date(ym.y, ym.m, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

  return (
    <Card
      title={title}
      right={
        <Right text={pctText(periodPercent(monthDays, byKey, habits))}>
          <NavButtons what="month" onMove={move} canForward={isPastOrNow} />
        </Right>
      }>
      <View style={styles.monthRow}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <Text key={i} style={[t.type.small, styles.monthCell, { color: t.mute, textAlign: 'center' }]}>
            {d}
          </Text>
        ))}
      </View>
      {rows.map((r) => (
        <View key={r.days[0]} style={styles.monthRow}>
          {r.days.map((d) =>
            inMonth(d) ? (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityLabel={`${longDay(d)}: ${dayScore(byKey.get(d) ?? null, habits).done} of ${activeHabits(habits).length}`}
                onPress={() => onOpenDay(d)}
                style={[styles.monthCell, d > todayKey && { opacity: 0.4 }]}>
                <HabitRing habits={habits} fields={byKey.get(d) ?? null} size={30} stroke={4} />
                <Text style={[styles.monthNum, { color: d === todayKey ? t.link : t.mute }]}>{Number(d.slice(8))}</Text>
              </Pressable>
            ) : (
              <View key={d} style={styles.monthCell} />
            ),
          )}
        </View>
      ))}
    </Card>
  );
}

function YearCard({ todayKey, habits, byKey, onOpenDay }: Data) {
  const t = useTheme();
  const [year, setYear] = useState(parseKey(todayKey).getFullYear());
  const [seen, setSeen] = useState(todayKey);
  if (seen !== todayKey) {
    setSeen(todayKey);
    if (year === parseKey(seen).getFullYear()) setYear(parseKey(todayKey).getFullYear());
  }
  const first = `${year}-01-01`;
  const lead = (parseKey(first).getDay() + 6) % 7; // Monday = 0
  const count = Math.round((new Date(year + 1, 0, 1).getTime() - new Date(year, 0, 1).getTime()) / 86_400_000);
  const days = Array.from({ length: count }, (_, i) => addDays(first, i));
  const weeks = Math.ceil((lead + count) / 7);
  const columns = Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, k) => {
      const i = w * 7 + k - lead;
      return i >= 0 && i < count ? days[i] : null;
    }),
  );
  const past = days.filter((d) => d <= todayKey);
  const started = past.filter((d) => dayScore(byKey.get(d) ?? null, habits).percent !== null).length;
  const color = (level: number) => (level === 0 ? t.line : withAlpha(HEAT, HEAT_ALPHA[level]));

  return (
    <Card
      title={String(year)}
      right={
        <Right text={`${pctText(periodPercent(days, byKey, habits))} · ${started} days`}>
          <NavButtons what="year" onMove={(n) => setYear(year + n)} canForward={year < parseKey(todayKey).getFullYear()} />
        </Right>
      }>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={[styles.row, { gap: 3, alignItems: 'flex-start' }]}>
          {columns.map((col, w) => (
            <View key={w} style={{ gap: 3 }}>
              {col.map((d, k) =>
                d ? (
                  <Pressable
                    key={k}
                    accessibilityRole="button"
                    accessibilityLabel={`${longDay(d)}: ${pctText(dayScore(byKey.get(d) ?? null, habits).percent)}`}
                    onPress={() => onOpenDay(d)}
                    style={[
                      styles.heat,
                      { backgroundColor: color(shade(dayScore(byKey.get(d) ?? null, habits).percent)) },
                      d === todayKey && { borderWidth: 1.5, borderColor: t.link },
                    ]}
                  />
                ) : (
                  <View key={k} style={styles.heat} />
                ),
              )}
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={[styles.row, { gap: 4, marginTop: t.space.sm, justifyContent: 'flex-end' }]}>
        <Text style={[t.type.small, { color: t.mute }]}>Less</Text>
        {[0, 1, 2, 3, 4, 5].map((l) => (
          <View key={l} style={[styles.heat, { backgroundColor: color(l) }]} />
        ))}
        <Text style={[t.type.small, { color: t.mute }]}>More</Text>
      </View>
    </Card>
  );
}

export function HabitsScreen({ onOpenDay }: { onOpenDay: (key: string) => void }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const todayKey = dayKey(useNow(60_000));
  const { habits } = useSharedSettings();
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const today = byKey.get(todayKey) ?? null;
  const s = dayScore(today, habits);
  const data: Data = { todayKey, habits, byKey, onOpenDay };
  const wide = width >= SIDEBAR_MIN_WIDTH;
  const gap = { gap: t.space.md };

  const todayCard = (
    <Card title="Today" right={<Right text={`${s.done} of ${s.total}`} />}>
      <View style={[styles.center, { marginBottom: t.space.md, gap: 4 }]}>
        <HabitRing habits={habits} fields={today} size={150} stroke={15} label={`${s.done}/${s.total}`} />
        <Text style={[t.type.small, { color: t.mute }]}>habits done</Text>
      </View>
      <HabitRows dateKey={todayKey} />
    </Card>
  );

  return (
    <ScrollView contentContainerStyle={[styles.content, gap]}>
      {wide ? (
        <>
          <View style={[styles.columns, gap]}>
            <View style={styles.narrowCol}>{todayCard}</View>
            <View style={styles.wideCol}>
              <WeekCard {...data} />
            </View>
          </View>
          <View style={[styles.columns, gap]}>
            <View style={styles.narrowCol}>
              <MonthCard {...data} />
            </View>
            <View style={styles.wideCol}>
              <YearCard {...data} />
            </View>
          </View>
        </>
      ) : (
        <>
          {todayCard}
          <WeekCard {...data} />
          <MonthCard {...data} />
          <YearCard {...data} />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: 1100, width: '100%', alignSelf: 'center' },
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  narrowCol: { flex: 1, minWidth: 0 },
  wideCol: { flex: 2, minWidth: 0 },
  center: { alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  nav: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  navGlyph: { fontSize: 20, lineHeight: 22, fontWeight: '500' },
  weekRings: { flexDirection: 'row', justifyContent: 'space-between' },
  weekDay: { alignItems: 'center', gap: 4, flex: 1 },
  habitName: { flex: 1, minWidth: 0, fontWeight: '600' },
  cells: { flexDirection: 'row' },
  cellHit: { width: 26, height: 30, alignItems: 'center', justifyContent: 'center' },
  cell: { width: 18, height: 18, borderRadius: 9, borderWidth: 2 },
  count: { width: 34, textAlign: 'right' },
  monthRow: { flexDirection: 'row' },
  monthCell: { flex: 1, alignItems: 'center', paddingVertical: 3 },
  monthNum: { fontSize: 10, fontWeight: '600', marginTop: 1 },
  heat: { width: 11, height: 11, borderRadius: 3 },
});
