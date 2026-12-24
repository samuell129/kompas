// Habits (spec 8.4; Apple redesign, 24 Dec 2026): today's ring and ticks, the last 7 days as rings over a
// habit × day grid (any shown day can be ticked: none is in the future), a month of rings with the
// day inside, and six months as a heat map with each habit's share of those days.
// Percentages of days count started days only.
import { PageHeader, homeLink } from '../ui/PageHeader';
import { useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useWindowSize } from '../ui/useWindowSize';
import { Pressable } from '../ui/Pressable';
import { addDays, dayKey, monthGrid, parseKey } from '../days/dates';
import { activeHabits, countsOn, dayScore, habitKey, isDone, withField, type DayFields } from '../days/dayFields';
import { daysByKey, periodPercent, shade } from '../days/habitStats';
import { useIndex } from '../data/useIndex';
import { useDays } from '../notes/NotesContext';
import type { Habit } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { ArrowButton } from '../ui/ArrowButton';
import { useTheme } from '../ui/appearance';
import { Card } from '../ui/Card';
import { withAlpha } from '../ui/controls';
import { Columns } from '../ui/Columns';
import { SPLIT_MIN } from '../ui/Sheet';
import { GlassCard } from '../ui/glass';
import { HabitRing } from '../ui/HabitRing';
import { HABIT_CHECK, HabitRows, TickCircle } from '../ui/HabitRows';
import { useNow } from '../ui/useNow';
import { NARROW_TABLE } from '../ui/narrowTable';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { saveOrTell } from '../ui/notice';
import { readable } from '../ui/readable';
import { usePaper } from '../ui/paper';

const HEAT = '#34C759';
const HEAT_ALPHA = [0, 0.22, 0.4, 0.58, 0.76, 0.95];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const longDay = (key: string) =>
  parseKey(key).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
const short = (key: string, opts: Intl.DateTimeFormatOptions) => parseKey(key).toLocaleDateString('en-GB', opts);
const pctText = (p: number | null) => (p === null ? '–' : `${p}%`);

function NavButtons({ what, onMove, canForward = true }: { what: string; onMove: (n: number) => void; canForward?: boolean }) {
  return (
    <View style={[styles.row, { gap: 4, marginLeft: 4 }]}>
      <ArrowButton dir="left" label={`Previous ${what}`} onPress={() => onMove(-1)} />
      <ArrowButton dir="right" label={`Next ${what}`} onPress={() => onMove(1)} disabled={!canForward} />
    </View>
  );
}

function Right({ text, children }: { text: string; children?: ReactNode }) {
  const t = useTheme();
  const narrow = useWindowSize().width < NARROW_TABLE;
  return (
    <View style={[styles.row, { gap: t.space.sm }]}>
      {!(narrow && children) && !!text && <Text style={{ color: t.onWall2, fontSize: 14 }}>{text}</Text>}
      {children}
    </View>
  );
}

/** A narrow card's figure, under the title: beside the title and the arrows it has no room. */
function NarrowFigure({ text }: { text: string }) {
  const t = useTheme();
  if (useWindowSize().width >= NARROW_TABLE || !text) return null;
  return <Text style={{ color: t.mute, fontSize: 14, marginBottom: t.space.sm }}>{text}</Text>;
}

interface Data {
  todayKey: string;
  habits: Habit[];
  byKey: Map<string, DayFields>;
  onOpenDay: (key: string) => void;
}

/** The columns beside the seven days: a habit's name, and its count. */
const NAME_W = 170;
const COUNT_W = 44;

/** The week's seven rings: up to 52 px, and never wider than seven fit across the card. */
export const weekRingSize = (windowWidth: number) => Math.max(28, Math.min(52, Math.floor((windowWidth - 64 - 6 * 4) / 7)));

function WeekCard({ todayKey, habits, byKey, onOpenDay }: Data) {
  const t = useTheme();
  const windowWidth = useWindowSize().width;
  const ring = weekRingSize(windowWidth);
  const wide = windowWidth >= SPLIT_MIN;
  const narrow = windowWidth < NARROW_TABLE;
  const days = useDays();
  const [end, setEnd] = useState(todayKey);
  // Left open overnight: a card showing the days up to the old today follows to the new one.
  const [seen, setSeen] = useState(todayKey);
  if (seen !== todayKey) {
    setSeen(todayKey);
    if (end === seen) setEnd(todayKey);
  }
  const week = Array.from({ length: 7 }, (_, i) => addDays(end, i - 6));
  const active = activeHabits(habits);
  // A retired habit still shows on days where it was ticked, so past ticks stay visible.
  const rows = habits.filter((h) => !h.retired || week.some((d) => isDone(byKey.get(d) ?? null, h.id)));
  const title =
    end === todayKey
      ? 'Last 7 days'
      : `${short(week[0], { day: 'numeric', month: 'short' })} – ${short(week[6], { day: 'numeric', month: 'short' })}`;
  const pct = periodPercent(week, byKey, habits);
  const figure = pct === null ? '' : `${pct} %`;

  const toggle = (key: string, h: Habit, done: boolean) => {
    void saveOrTell(`${h.name} not saved`, () => days.update(key, (f) => withField(f, habitKey(h.id), !done)), { key: `day:${key}` });
  };

  return (
    <Card
      title={title}
      testID="habits-week"
      right={
        <Right text={figure}>
          <NavButtons what="week" onMove={(n) => setEnd(addDays(end, 7 * n))} canForward={end < todayKey} />
        </Right>
      }
    >
      <NarrowFigure text={figure} />
      <View style={[styles.weekRings, wide && { paddingLeft: NAME_W, paddingRight: COUNT_W }]}>
        {week.map((d) => {
          const fields = byKey.get(d) ?? null;
          const s = dayScore(fields, habits, d);
          const isToday = d === todayKey;
          return (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityLabel={`${longDay(d)}: ${s.done} of ${s.total}`}
              onPress={() => onOpenDay(d)}
              style={styles.weekDay}
            >
              <Text
                style={{
                  color: isToday ? t.ink : t.mute,
                  fontSize: 12,
                  fontWeight: isToday ? '700' : '400',
                  textAlign: 'center',
                }}
              >
                {short(d, { weekday: 'short' })}
                {wide ? ' ' : '\n'}
                {Number(d.slice(8))}
              </Text>
              <HabitRing habits={habits} day={d} fields={fields} size={ring} stroke={5} />
              <View style={[styles.ringNumber, { height: ring }]} pointerEvents="none">
                <Text style={{ color: t.ink, fontSize: 12, fontWeight: isToday ? '700' : '600' }}>
                  {s.percent === null ? '–' : String(s.done)}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={{ marginTop: t.space.md }}>
        {rows.map((h) => {
          const of = week.filter((d) => countsOn(h, d, byKey.get(d) ?? null)).length;
          const count = week.filter((d) => isDone(byKey.get(d) ?? null, h.id)).length;
          const name = (
            <Text
              style={[styles.habitName, wide && { width: NAME_W, flexBasis: NAME_W }, { color: h.retired ? t.mute : t.ink }]}
              numberOfLines={1}
            >
              {h.name}
            </Text>
          );
          const cells = week.map((d) => {
            const done = isDone(byKey.get(d) ?? null, h.id);
            return (
              <Pressable
                key={d}
                accessibilityRole="checkbox"
                accessibilityLabel={`${h.name}, ${longDay(d)}`}
                accessibilityState={{ checked: done }}
                onPress={() => toggle(d, h, done)}
                style={styles.cellHit}
              >
                <TickCircle color={done ? h.color : t.mute} checked={done} size={22} check={HABIT_CHECK} />
              </Pressable>
            );
          });
          const total = <Text style={[styles.count, { color: t.ink }]}>{of ? `${count}/${of}` : '–'}</Text>;
          return narrow ? (
            <View key={h.id} style={{ paddingTop: 6 }}>
              <View style={[styles.row, { justifyContent: 'space-between' }]}>
                {name}
                {total}
              </View>
              <View style={styles.row}>{cells}</View>
            </View>
          ) : (
            <View key={h.id} style={[styles.row, { minHeight: 40 }]}>
              {name}
              {cells}
              {total}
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
  const isPastOrNow = ym.y < today.getFullYear() || (ym.y === today.getFullYear() && ym.m < today.getMonth());
  const move = (n: number) => {
    const d = new Date(ym.y, ym.m + n, 1);
    setYm({ y: d.getFullYear(), m: d.getMonth() });
  };
  const dayLabel = (d: string) => {
    const s = dayScore(byKey.get(d) ?? null, habits, d);
    return `${longDay(d)}: ${s.done} of ${s.total}`;
  };
  const title = new Date(ym.y, ym.m, 1).toLocaleDateString('en-GB', {
    month: 'long',
    ...(ym.y === today.getFullYear() ? {} : { year: 'numeric' }),
  });
  const pct = periodPercent(monthDays, byKey, habits);
  const figure = pct === null ? '' : `${pct} %`;
  const ring = useWindowSize().width >= SPLIT_MIN ? 32 : 42;

  return (
    <Card
      title={title}
      testID="habits-month"
      right={
        <Right text={figure}>
          <NavButtons what="month" onMove={move} canForward={isPastOrNow} />
        </Right>
      }
    >
      <NarrowFigure text={figure} />
      <View style={styles.monthRow}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <Text key={i} style={[styles.monthCell, { color: t.mute, textAlign: 'center', fontSize: 12 }]}>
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
                accessibilityLabel={dayLabel(d)}
                onPress={() => onOpenDay(d)}
                style={styles.monthCell}
              >
                <View style={{ opacity: d > todayKey ? 0.55 : 1 }}>
                  <HabitRing habits={habits} day={d} fields={byKey.get(d) ?? null} size={ring} stroke={ring > 40 ? 4 : 3} />
                </View>
                <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
                  <View style={[styles.monthNumBox, d === todayKey && { backgroundColor: t.today }]}>
                    <Text style={[styles.monthNum, { color: d === todayKey ? t.onFill : t.ink }]}>{Number(d.slice(8))}</Text>
                  </View>
                </View>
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

// 20 + 4: each day's press area is 24 px, the least a finger can hit (13 + 4 was 17).
const HEAT_CELL = 20;
const HEAT_GAP = 4;
/** The heat map's weeks: six months. */
const WEEKS = 26;

function HalfYearCard({ todayKey, habits, byKey, onOpenDay }: Data) {
  const t = useTheme();
  const wide = useWindowSize().width >= SPLIT_MIN;
  /** How many half years back; 0 ends with this week. */
  const [back, setBack] = useState(0);
  const monday = addDays(todayKey, -((parseKey(todayKey).getDay() + 6) % 7));
  const first = addDays(monday, -7 * (WEEKS - 1) - back * 7 * WEEKS);
  const days = Array.from({ length: WEEKS * 7 }, (_, i) => addDays(first, i));
  const columns = Array.from({ length: WEEKS }, (_, w) => days.slice(w * 7, w * 7 + 7).map((d) => (d <= todayKey ? d : null)));
  // A month's name sits under the column that holds its 1st.
  const monthAt = columns.map((col) => {
    const firstOfMonth = col.find((d) => d?.endsWith('-01'));
    return firstOfMonth ? MONTHS[Number(firstOfMonth.slice(5, 7)) - 1] : '';
  });
  const past = days.filter((d) => d <= todayKey);
  const started = past.filter((d) => dayScore(byKey.get(d) ?? null, habits, d).percent !== null).length;
  const monthYear = (d: string) => short(d, { month: 'short', year: 'numeric' });
  const title = back === 0 ? 'Last 6 months' : `${monthYear(days[0])} – ${monthYear(days[days.length - 1])}`;
  const color = (level: number) => (level === 0 ? t.line : withAlpha(HEAT, HEAT_ALPHA[level]));
  const figure = `${started} ${started === 1 ? 'day' : 'days'} with an entry`;
  // Open at the newest weeks (on the phone six months are wider than the card).
  const scroller = useRef<{ scrollToEnd: (o?: { animated?: boolean }) => void } | null>(null);
  // Each habit's share of the days so far, from the day it was added; any tick shows as at least 1 %.
  const share = (h: Habit) => {
    const of = past.filter((d) => countsOn(h, d, byKey.get(d) ?? null));
    const n = of.filter((d) => isDone(byKey.get(d) ?? null, h.id)).length;
    return of.length ? `${n ? Math.max(1, Math.round((n / of.length) * 100)) : 0} %` : '–';
  };

  const cell = wide ? styles.heatWide : styles.heatHit;
  const map = (
    <View>
      <View style={{ flexDirection: 'row' }}>
        {columns.map((col, w) => (
          <View key={w} style={wide ? { flex: 1 } : undefined}>
            {col.map((d, k) =>
              d ? (
                <Pressable
                  key={k}
                  tabIndex={-1} // 180 stops for the Tab key; the month's days open the same pages
                  accessibilityRole="button"
                  accessibilityLabel={`${longDay(d)}: ${pctText(dayScore(byKey.get(d) ?? null, habits, d).percent)}`}
                  onPress={() => onOpenDay(d)}
                  style={cell}
                >
                  <View
                    style={[
                      styles.heat,
                      { backgroundColor: color(shade(dayScore(byKey.get(d) ?? null, habits, d).percent)) },
                      d === todayKey && { borderWidth: 1.5, borderColor: t.link },
                    ]}
                  />
                </Pressable>
              ) : (
                <View key={k} style={cell} />
              ),
            )}
            <Text numberOfLines={1} style={[styles.monthLabel, { color: t.mute }]}>
              {monthAt[w]}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );

  return (
    <Card
      title={title}
      testID="habits-half"
      right={
        <Right text={figure}>
          <NavButtons what="6 months" onMove={(n) => setBack(back - n)} canForward={back > 0} />
        </Right>
      }
    >
      <NarrowFigure text={figure} />
      {wide ? (
        map
      ) : (
        <ScrollView ref={scroller as never} horizontal onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}>
          {map}
        </ScrollView>
      )}
      <View style={[styles.row, { flexWrap: 'wrap', gap: 4, marginTop: t.space.md }]}>
        <Text style={[t.type.small, { color: t.mute, flexGrow: 1 }]}>Completed habits per day</Text>
        <Text style={[t.type.small, { color: t.mute }]}>Less</Text>
        {[0, 1, 3, 5].map((l) => (
          <View key={l} style={[styles.legend, { backgroundColor: color(l) }]} />
        ))}
        <Text style={[t.type.small, { color: t.mute }]}>More</Text>
      </View>
      <View style={[styles.rule, { backgroundColor: t.line }]} />
      <View style={styles.shares}>
        {activeHabits(habits).map((h) => (
          <View key={h.id} style={styles.share}>
            <Text style={{ color: readable(h.color, t.dark), fontSize: 18, fontWeight: '700' }}>{share(h)}</Text>
            <Text numberOfLines={1} style={[t.type.small, { color: t.mute }]}>
              {h.name}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

type Go = '/' | '/journal' | '/settings?pane=habits';

export function HabitsScreen({ onOpenDay, onGo }: { onOpenDay: (key: string) => void; onGo?: (href: Go) => void }) {
  const t = useTheme();
  const wide = useWindowSize().width >= SPLIT_MIN;
  const todayKey = dayKey(useNow(60_000));
  const { habits } = useSharedSettings();
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const today = byKey.get(todayKey) ?? null;
  const s = dayScore(today, habits, todayKey);
  const data: Data = { todayKey, habits, byKey, onOpenDay };

  const todayCard = (
    <GlassCard testID="habits-today">
      <View style={[styles.center, { marginBottom: t.space.md }]}>
        <HabitRing habits={habits} day={todayKey} fields={today} size={150} stroke={14} label={`${s.done}/${s.total}`} />
      </View>
      <HabitRows dateKey={todayKey} icons={false} divided />
    </GlassCard>
  );

  const paper = usePaper('whole');
  return (
    <PageScroll {...paper} contentContainerStyle={[styles.content, { gap: t.space.md }]}>
      <PageHeader
        title="Habits"
        facts={longDay(todayKey)}
        links={
          onGo && [
            homeLink(() => onGo('/')),
            { label: 'Personal journal', onPress: () => onGo('/journal'), phone: { in: 'menu', icon: ['auto_stories', 'book'] } },
            {
              label: 'Edit habits',
              onPress: () => onGo('/settings?pane=habits'),
              phone: { in: 'menu', icon: ['tune', 'slider.horizontal.3'] },
            },
          ]
        }
      />
      {wide ? (
        <Columns sizes={[284, 1]}>
          <>
            {todayCard}
            <MonthCard {...data} />
          </>
          <>
            <WeekCard {...data} />
            <HalfYearCard {...data} />
          </>
        </Columns>
      ) : (
        <>
          {todayCard}
          <WeekCard {...data} />
          <MonthCard {...data} />
          <HalfYearCard {...data} />
        </>
      )}
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  rule: { height: StyleSheet.hairlineWidth, marginVertical: 16 },
  weekRings: { flexDirection: 'row', justifyContent: 'space-between' },
  weekDay: { alignItems: 'center', gap: 8, flex: 1, minWidth: 0 },
  habitName: { flexBasis: 150, flexShrink: 1, minWidth: 72, fontSize: 16, paddingRight: 6 },
  cellHit: { flex: 1, minWidth: 24, height: 40, alignItems: 'center', justifyContent: 'center' },
  ringNumber: { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  count: { width: COUNT_W, textAlign: 'right', fontSize: 14, fontWeight: '700' },
  monthRow: { flexDirection: 'row' },
  monthCell: { flex: 1, alignItems: 'center', paddingVertical: 4 },
  monthNumBox: { width: 22, height: 22, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  monthNum: { fontSize: 11, fontWeight: '700' },
  heatHit: { width: HEAT_CELL + HEAT_GAP, height: HEAT_CELL + HEAT_GAP, padding: HEAT_GAP / 2 },
  heatWide: { height: HEAT_CELL + HEAT_GAP, padding: HEAT_GAP / 2 },
  heat: { flex: 1, borderRadius: 4 },
  legend: { width: 14, height: 14, borderRadius: 4 },
  monthLabel: { fontSize: 12, width: 40, height: 18, marginTop: 4, marginLeft: HEAT_GAP / 2 },
  shares: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  share: { flex: 1, minWidth: 90, gap: 2 },
});
