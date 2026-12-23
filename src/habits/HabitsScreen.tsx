// Habits (spec 8.4; owner's mockup 2026-12-14): today's ring and ticks, the last 7 days as rings over a
// habit × day grid (any shown day can be ticked: none is in the future), a month of rings with the
// day inside, and the year as a heat map with each habit's share of the year's days.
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
import { SIDEBAR_MIN_WIDTH, SIDEBAR_WIDTH } from '../ui/GlassTabBar';
import { HabitRing } from '../ui/HabitRing';
import { HabitRows } from '../ui/HabitRows';
import { useNow } from '../ui/useNow';
import { NARROW_TABLE } from '../ui/narrowTable';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { saveOrTell } from '../ui/notice';
import { readable } from '../ui/readable';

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
      {!(narrow && children) && <Text style={{ color: t.mute, fontSize: 15 }}>{text}</Text>}
      {children}
    </View>
  );
}

/** A narrow card's figure, under the title: beside the title and the arrows it has no room. */
function NarrowFigure({ text }: { text: string }) {
  const t = useTheme();
  if (useWindowSize().width >= NARROW_TABLE || !text) return null;
  return <Text style={{ color: t.mute, fontSize: 15, marginBottom: t.space.sm }}>{text}</Text>;
}

interface Data {
  todayKey: string;
  habits: Habit[];
  byKey: Map<string, DayFields>;
  onOpenDay: (key: string) => void;
}

const CARD = { flex: 1 } as const;

/** PC: a card fills its column so the two side by side are as tall; phone: it grows with its content. */
function useCardStyle() {
  return useWindowSize().width >= SIDEBAR_MIN_WIDTH ? CARD : undefined;
}

/** The week's seven rings: up to 92 px, and never wider than seven fit across the card (on the PC it takes two
 *  thirds of the page beside the menu strip, on the phone all of it). */
export function weekRingSize(windowWidth: number): number {
  const card = windowWidth >= SIDEBAR_MIN_WIDTH ? ((windowWidth - SIDEBAR_WIDTH - 100) * 2) / 3 - 40 : windowWidth - 64;
  return Math.max(28, Math.min(92, Math.floor((card - 6 * 4) / 7)));
}

function WeekCard({ todayKey, habits, byKey, onOpenDay }: Data) {
  const t = useTheme();
  const cardStyle = useCardStyle();
  const windowWidth = useWindowSize().width;
  const ring = weekRingSize(windowWidth);
  const phone = windowWidth < SIDEBAR_MIN_WIDTH;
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
  const figure = pct === null ? '' : `${pct}% complete`;

  const toggle = (key: string, h: Habit, done: boolean) => {
    void saveOrTell(`${h.name} not saved`, () => days.update(key, (f) => withField(f, habitKey(h.id), !done)), { key: `day:${key}` });
  };

  return (
    <Card
      title={title}
      style={cardStyle}
      testID="habits-week"
      right={
        <Right text={figure}>
          <NavButtons what="week" onMove={(n) => setEnd(addDays(end, 7 * n))} canForward={end < todayKey} />
        </Right>
      }
    >
      <NarrowFigure text={figure} />
      <View style={styles.weekRings}>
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
                  fontSize: phone ? 12 : 14,
                  fontWeight: isToday ? '700' : '400',
                  textAlign: 'center',
                }}
              >
                {short(d, { weekday: 'short' })}
                {phone ? '\n' : ' '}
                {Number(d.slice(8))}
              </Text>
              <HabitRing habits={habits} day={d} fields={fields} size={ring} stroke={Math.max(4, Math.round(ring / 10))} />
              <Text style={{ color: t.mute, fontSize: 14 }}>
                <Text style={{ color: t.ink, fontWeight: '700' }}>{s.percent === null ? '–' : String(s.done)}</Text>
                {`/${s.total}`}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={[styles.rule, { backgroundColor: t.line }]} />
      <View>
        {rows.map((h) => {
          const of = week.filter((d) => countsOn(h, d, byKey.get(d) ?? null)).length;
          const count = week.filter((d) => isDone(byKey.get(d) ?? null, h.id)).length;
          const name = (
            <Text style={[styles.habitName, { color: h.retired ? t.mute : t.ink }]} numberOfLines={1}>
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
                <View style={[styles.cell, { borderColor: done ? h.color : t.mute }, done && { backgroundColor: h.color }]} />
              </Pressable>
            );
          });
          const total = <Text style={[styles.count, { color: readable(h.color, t.dark) }]}>{of ? `${count}/${of}` : '–'}</Text>;
          return narrow ? (
            <View key={h.id} style={{ paddingTop: 6 }}>
              <View style={[styles.row, { justifyContent: 'space-between' }]}>
                {name}
                {total}
              </View>
              <View style={styles.row}>{cells}</View>
            </View>
          ) : (
            <View key={h.id} style={[styles.row, { minHeight: 41 }]}>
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
  const cardStyle = useCardStyle();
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
  const title = new Date(ym.y, ym.m, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const figure = pctText(periodPercent(monthDays, byKey, habits));

  return (
    <Card
      title={title}
      style={cardStyle}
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
          <Text key={i} style={[styles.monthCell, { color: t.mute, textAlign: 'center', fontSize: 13 }]}>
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
                  <HabitRing habits={habits} day={d} fields={byKey.get(d) ?? null} size={42} stroke={4} />
                </View>
                <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
                  <View style={[styles.monthNumBox, d === todayKey && { backgroundColor: t.ink }]}>
                    <Text style={[styles.monthNum, { color: d === todayKey ? t.onInk : t.ink }]}>{Number(d.slice(8))}</Text>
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

function YearCard({ todayKey, habits, byKey, onOpenDay }: Data) {
  const t = useTheme();
  const cardStyle = useCardStyle();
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
  // A month's name sits over the column that holds its 1st.
  const monthAt = columns.map((col) => {
    const firstOfMonth = col.find((d) => d?.endsWith('-01'));
    return firstOfMonth ? MONTHS[Number(firstOfMonth.slice(5, 7)) - 1] : '';
  });
  const past = days.filter((d) => d <= todayKey);
  const started = past.filter((d) => dayScore(byKey.get(d) ?? null, habits, d).percent !== null).length;
  const color = (level: number) => (level === 0 ? t.line : withAlpha(HEAT, HEAT_ALPHA[level]));
  const pct = periodPercent(days, byKey, habits);
  const figure = `${pct === null ? '–' : `${pct}% complete`}, ${started} days`;
  // Open at the newest weeks (the year is wider than the card).
  const scroller = useRef<{ scrollToEnd: (o?: { animated?: boolean }) => void } | null>(null);
  // Each habit's share of the year's days so far, from the day it was added; any tick shows as at least 1 %.
  const share = (h: Habit) => {
    const of = past.filter((d) => countsOn(h, d, byKey.get(d) ?? null));
    const n = of.filter((d) => isDone(byKey.get(d) ?? null, h.id)).length;
    return of.length ? `${n ? Math.max(1, Math.round((n / of.length) * 100)) : 0}%` : '–';
  };

  return (
    <Card
      title={String(year)}
      style={cardStyle}
      testID="habits-year"
      right={
        <Right text={figure}>
          <NavButtons what="year" onMove={(n) => setYear(year + n)} canForward={year < parseKey(todayKey).getFullYear()} />
        </Right>
      }
    >
      <NarrowFigure text={figure} />
      <View style={styles.row}>
        <View style={{ width: 30, paddingTop: 18, gap: HEAT_GAP }}>
          {['Mon', '', 'Wed', '', 'Fri', '', ''].map((l, k) => (
            <Text key={k} style={[styles.heatLabel, { color: t.mute }]}>
              {l}
            </Text>
          ))}
        </View>
        <ScrollView
          ref={scroller as never}
          horizontal
          style={{ flex: 1 }}
          onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}
        >
          <View>
            <View style={[styles.row, { gap: HEAT_GAP, height: 18 }]}>
              {monthAt.map((m, w) => (
                <View key={w} style={{ width: HEAT_CELL, overflow: 'visible' }}>
                  {m ? <Text style={[styles.monthLabel, { color: t.mute }]}>{m}</Text> : null}
                </View>
              ))}
            </View>
            <View style={[styles.row, { alignItems: 'flex-start' }]}>
              {columns.map((col, w) => (
                <View key={w}>
                  {col.map((d, k) =>
                    d ? (
                      <Pressable
                        key={k}
                        tabIndex={-1} // 365 stops for the Tab key; the month's days open the same pages
                        accessibilityRole="button"
                        accessibilityLabel={`${longDay(d)}: ${pctText(dayScore(byKey.get(d) ?? null, habits, d).percent)}`}
                        onPress={() => onOpenDay(d)}
                        style={styles.heatHit}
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
                      <View key={k} style={styles.heatHit} />
                    ),
                  )}
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      </View>
      <View style={[styles.row, { flexWrap: 'wrap', gap: 4, marginTop: t.space.md }]}>
        <Text style={[t.type.small, { color: t.mute, flexGrow: 1 }]}>Completed habits per day</Text>
        <Text style={[t.type.small, { color: t.mute }]}>Less</Text>
        {[0, 1, 3, 5].map((l) => (
          <View key={l} style={[styles.heat, { backgroundColor: color(l) }]} />
        ))}
        <Text style={[t.type.small, { color: t.mute }]}>More</Text>
      </View>
      <View style={[styles.rule, { backgroundColor: t.line }]} />
      <View style={styles.shares}>
        {activeHabits(habits).map((h) => (
          <View key={h.id} style={styles.share}>
            <Text style={{ color: readable(h.color, t.dark), fontSize: 26, fontWeight: '700' }}>{share(h)}</Text>
            <Text numberOfLines={1} style={[t.type.small, { color: t.mute }]}>
              {h.name}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

export function HabitsScreen({ onOpenDay, onGo }: { onOpenDay: (key: string) => void; onGo?: (href: '/' | '/journal') => void }) {
  const t = useTheme();
  const { width } = useWindowSize();
  const todayKey = dayKey(useNow(60_000));
  const { habits } = useSharedSettings();
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const today = byKey.get(todayKey) ?? null;
  const s = dayScore(today, habits, todayKey);
  const data: Data = { todayKey, habits, byKey, onOpenDay };
  const wide = width >= SIDEBAR_MIN_WIDTH;
  const gap = { gap: t.space.md };

  const todayCard = (
    <Card title="Today" testID="habits-today" style={wide ? CARD : undefined} right={<Right text={`${s.done} of ${s.total}`} />}>
      <View style={[styles.center, { marginBottom: t.space.md, gap: 4 }]}>
        <HabitRing habits={habits} day={todayKey} fields={today} size={150} stroke={14} label={`${s.done}/${s.total}`} />
        <Text style={[t.type.small, { color: t.mute }]}>habits done</Text>
      </View>
      <HabitRows dateKey={todayKey} icons={false} divided />
    </Card>
  );

  return (
    <PageScroll contentContainerStyle={[styles.content, gap]}>
      <PageHeader
        title="Habits"
        facts={longDay(todayKey)}
        links={
          onGo && [
            homeLink(() => onGo('/')),
            { label: 'Personal journal', onPress: () => onGo('/journal'), phone: { in: 'menu', icon: ['auto_stories', 'book'] } },
          ]
        }
      />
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
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  head: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'flex-start', justifyContent: 'space-between' },
  columns: { flexDirection: 'row', alignItems: 'stretch' },
  narrowCol: { flex: 1, minWidth: 0 },
  wideCol: { flex: 2, minWidth: 0 },
  center: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  rule: { height: StyleSheet.hairlineWidth, marginVertical: 16 },
  weekRings: { flexDirection: 'row', justifyContent: 'space-between' },
  weekDay: { alignItems: 'center', gap: 8, flex: 1, minWidth: 0 },
  habitName: { flexBasis: 150, flexShrink: 1, minWidth: 72, fontSize: 15, paddingRight: 6 },
  cellHit: { flex: 1, minWidth: 24, height: 36, alignItems: 'center', justifyContent: 'center' },
  cell: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5 },
  count: { width: 40, textAlign: 'right', fontSize: 15, fontWeight: '700' },
  monthRow: { flexDirection: 'row' },
  monthCell: { flex: 1, alignItems: 'center', paddingVertical: 4 },
  monthNumBox: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  monthNum: { fontSize: 11, fontWeight: '700' },
  heatHit: { width: HEAT_CELL + HEAT_GAP, height: HEAT_CELL + HEAT_GAP },
  heat: { width: HEAT_CELL, height: HEAT_CELL, borderRadius: 3 },
  heatLabel: { fontSize: 11, height: HEAT_CELL, lineHeight: HEAT_CELL },
  monthLabel: { fontSize: 12, width: 40 },
  shares: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  share: { flex: 1, minWidth: 90, gap: 2 },
});
