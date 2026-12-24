// The Calendar tab (spec 8.10): month or week, Google events beside dated tasks, holidays, area and
// kind filters, a legend of the shown calendars, and the chosen day's panel.
import { PageHeader, type PageAction } from '../ui/PageHeader';
import { useAreaParam } from '../areas/useAreaParam';
import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { useFocusEffect } from 'expo-router';
import { onShortcut } from '../ui/shortcuts';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRealWindowSize, useWindowSize } from '../ui/useWindowSize';
import { OnSheetContext } from '../ui/appearance';
import { AROUND, Column, useBleed, useSplit, useWideSheet } from '../ui/Sheet';
import { TextButton } from '../ui/SectionTitle';
import { isOverdue } from '../tasks/task';
import { addDays, dayKey, isoWeek, monthGrid, parseKey, weekDays } from '../days/dates';
import { CALENDAR_AREAS, areaOfCalendar, calendarAreaColor, icalCalendarId } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useTasks } from '../tasks/TasksScreen';
import { useNewTask } from '../tasks/NewTask';
import { ArrowButton } from '../ui/ArrowButton';
import { Button, Segmented } from '../ui/controls';
import { SymbolView } from 'expo-symbols';
import { FilterChip } from '../ui/FilterChip';
import { GlassCard } from '../ui/glass';
import { SIDEBAR_MIN_WIDTH, THREE_COLUMNS } from '../ui/GlassTabBar';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { DayPanel } from './DayPanel';
import { eventDays } from './event';
import { monthsCovering, useCalendarList, useMonthEvents, type EventsStatus } from './EventsProvider';
import { NOT_WORK, areaMatches, dayItems, type DayFilter, type DayItem } from './layout';
import { MonthView } from './MonthView';
import { WeekView, weekRange } from './WeekView';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { FilterStrip } from '../ui/FilterStrip';
import { RoundButton, usePhoneTop } from '../ui/phoneTop';
import { usePaper } from '../ui/paper';

export interface CalendarNav {
  onOpenTask: (id: string) => void;
  onOpenEvent: (calendarId: string, eventId: string) => void;
  onNewEvent: (day: string) => void;
}

type View_ = 'month' | 'week';

const monthLabel = (day: string) => parseKey(day).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const shortMonth = (day: string) => parseKey(day).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
/** The chosen day's column on the PC. */
const DAY_W = 312;
const p2 = (n: number) => String(n).padStart(2, '0');

export function statusNote(status: EventsStatus, loadedAt: number | null): string | null {
  switch (status) {
    case 'not-set-up':
      return 'Calendar not connected — see Settings';
    case 'offline': {
      if (loadedAt === null) return 'Offline — no events saved on this device';
      const at = new Date(loadedAt);
      return `Offline — events from ${p2(at.getHours())}:${p2(at.getMinutes())}`;
    }
    case 'google-auth':
      return 'Google access needs renewing — see Settings';
    case 'signed-out':
      return 'Sign in to OneDrive to see events';
    case 'not-member':
      return 'Not on this Kompas yet — see Settings';
    case 'google-not-connected':
      return 'Google Calendar not connected — see Settings';
    case 'failed':
      return 'Events could not be loaded';
    default:
      return null;
  }
}

export function CalendarScreen({ onOpenTask, onOpenEvent, onNewEvent, initialArea }: CalendarNav & { initialArea?: string }) {
  const paper = usePaper('whole');
  const t = useTheme();
  const { width } = useWindowSize();
  const wide = width >= SIDEBAR_MIN_WIDTH;
  const phone = usePhoneTop() !== null;
  /** On the PC's sheet the grid takes it whole, with the chosen day in a column at its right. */
  const onSheet = useContext(OnSheetContext);
  const split = useSplit();
  const bleed = onSheet && split;
  useBleed(bleed);
  useWideSheet(bleed);
  const sheetW = useRealWindowSize().width - AROUND;
  const now = useNow(60_000);
  const today = dayKey(now);
  const [view, setView] = useState<View_>('month');
  const [anchor, setAnchor] = useState(today);
  const [selected, setSelected] = useState(today);
  const [area, setArea] = useAreaParam(initialArea, [...CALENDAR_AREAS, { id: NOT_WORK }]);
  const [showTasks, setShowTasks] = useState(true);
  const [showEvents, setShowEvents] = useState(true);
  const [filtering, setFiltering] = useState(false);
  const settings = useSharedSettings();
  const calendars = useCalendarList();
  const tasks = useTasks();
  const newTask = useNewTask();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const gridY = useRef(0);

  const anchorDate = parseKey(anchor);
  const rows = view === 'month' ? monthGrid(anchorDate.getFullYear(), anchorDate.getMonth()) : [{ week: 0, days: weekDays(anchor) }];
  const first = rows[0].days[0];
  const last = rows[rows.length - 1].days[6];
  const months = useMemo(() => monthsCovering(first, last), [first, last]);
  const { events: loaded, status, loadedAt } = useMonthEvents(months);

  const areaOf = useMemo(() => (id: string) => areaOfCalendar(settings, id), [settings]);
  const areaNameOf = (id: string) => CALENDAR_AREAS.find((a) => a.id === areaOf(id))?.name;
  const areaColorOf = (id: string) => calendarAreaColor(areaOf(id));
  // A calendar with an area shows its events in the area's colour (owner, 2026-12-14); others keep their own.
  const all = useMemo(
    () =>
      loaded.map((e) => {
        const color = calendarAreaColor(areaOf(e.calendarId));
        return color ? { ...e, color } : e;
      }),
    [loaded, areaOf],
  );
  const filter: DayFilter = { area, tasks: showTasks, events: showEvents, areaOf, done: true };
  const events = showEvents ? all.filter((e) => areaMatches(area, areaOf(e.calendarId))) : [];
  const month = anchor.slice(0, 7);
  const inRange = (e: (typeof all)[number]) =>
    view === 'month' ? eventDays(e).some((d) => d.startsWith(month)) : eventDays(e).some((d) => d >= first && d <= last);
  const count = events.filter(inRange).length;

  const itemsOf = (day: string) => dayItems(day, events, tasks, filter);
  const open = (item: DayItem) => (item.kind === 'event' ? onOpenEvent(item.calendarId ?? '', item.id) : onOpenTask(item.id));
  const addTask = (day: string) => newTask({ planned: day }, onOpenTask);

  const step = (dir: 1 | -1) => {
    if (view === 'week') return setAnchor(addDays(anchor, 7 * dir));
    const d = new Date(anchorDate.getFullYear(), anchorDate.getMonth() + dir, 1);
    setAnchor(dayKey(d));
  };
  // PC: ← and → step like the arrow buttons.
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  });
  // Only while Calendar is the tab showing (tabs stay mounted).
  useFocusEffect(
    useCallback(() => {
      const offPrev = onShortcut('previous', () => stepRef.current(-1));
      const offNext = onShortcut('next', () => stepRef.current(1));
      return () => {
        offPrev();
        offNext();
      };
    }, []),
  );
  const goToday = () => {
    setAnchor(today);
    setSelected(today);
  };

  const shownCalendars = [
    ...calendars.filter((c) => settings.calendars.find((x) => x.id === c.id)?.show !== false),
    ...settings.icalCalendars.filter((c) => c.show).map((c) => ({ id: icalCalendarId(c), name: c.name, color: c.color })),
  ];
  // The legend: each area some shown calendar has, then the shown calendars with no area, by name.
  const legend = [
    ...CALENDAR_AREAS.filter((a) => shownCalendars.some((c) => areaOf(c.id) === a.id)).map((a) => ({ ...a, id: `area-${a.id}` })),
    ...shownCalendars.filter((c) => !areaOf(c.id)),
  ];
  const note = statusNote(status, loadedAt);
  const taskCount = view === 'week' ? rows[0].days.reduce((n, d) => n + itemsOf(d).filter((i) => i.kind === 'task').length, 0) : 0;
  const name = view === 'month' ? monthLabel(`${month}-01`) : `Week ${isoWeek(parseKey(rows[0].days[0]))}`;
  const compact = phone || bleed;
  // A filter that is on is always seen: the row stays while it holds one.
  const filters = !compact || filtering || !!area || !showTasks || !showEvents;
  const dayInMonth = selected.startsWith(month);
  const room = sheetW - (view === 'month' ? DAY_W : 0);
  const goBack = <ArrowButton dir="left" label="Previous" size={36} onPress={() => step(-1)} />;
  const goOn = <ArrowButton dir="right" label="Next" size={36} onPress={() => step(1)} />;
  const subtitle =
    view === 'month'
      ? phone
        ? `${month.slice(0, 4)}${dayInMonth ? `, week ${isoWeek(parseKey(selected))}` : ''}`
        : `${count === 1 ? '1 event' : `${count} events`} this month`
      : `${weekRange(rows[0].days)}, ${count === 1 ? '1 event' : `${count} events`}, ${taskCount === 1 ? '1 task' : `${taskCount} tasks`}`;

  // Phone week: its day cards sit on the wallpaper themselves (owner's mockup 2026-12-14), no card around them.
  const Frame = bleed || (!wide && view === 'week') ? View : GlassCard;
  const grid = (
    <Frame style={{ gap: t.space.sm, flex: wide && !bleed ? 1 : undefined }} onLayout={(e) => (gridY.current = e.nativeEvent.layout.y)}>
      {view === 'month' ? (
        <MonthView
          rows={rows}
          month={month}
          today={today}
          selected={selected}
          wide={wide}
          now={now}
          events={events}
          itemsOf={itemsOf}
          onPressDay={setSelected}
          onAddTask={addTask}
          onOpen={open}
          flush={bleed}
          above={`${filters} ${note}`}
        />
      ) : (
        <WeekView
          days={rows[0].days}
          today={today}
          now={now}
          wide={wide}
          events={events}
          itemsOf={itemsOf}
          onOpen={open}
          onPressDay={setSelected}
          onReveal={(y) => scroll.current?.scrollTo({ y: gridY.current + y, animated: true })}
          areaName={areaNameOf}
          areaColor={areaColorOf}
        />
      )}
    </Frame>
  );
  // Today's list starts with what is late, as Tasks and Home do.
  const listed = new Set(itemsOf(today).map((i) => i.id));
  const late =
    selected === today && showTasks
      ? tasks
          .filter((x) => isOverdue(x, now) && !listed.has(x.id) && areaMatches(area, x.area))
          .sort((a, b) => a.due!.localeCompare(b.due!))
      : [];
  const dayPanel = (
    <DayPanel
      day={selected}
      items={itemsOf(selected)}
      late={late}
      now={now}
      onOpen={open}
      onAddTask={addTask}
      areaName={areaNameOf}
      areaColor={areaColorOf}
    />
  );
  // PC: the day panel sits beside the month, as tall as its content (owner's mockup); the week fills the width.
  const legendRow = (
    <View style={styles.legend}>
      {legend.map((c) => (
        <View key={c.id} testID={`legend-${c.id}`} style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: c.color }]} />
          <Text style={[t.type.small, { color: t.onWall2 }]}>{c.name}</Text>
        </View>
      ))}
    </View>
  );

  const arrows = (
    <>
      <RoundButton label="Previous" icon={['chevron_left', 'chevron.left']} onPress={() => step(-1)} />
      {bleed && <TextButton label="Today" onPress={goToday} />}
      <RoundButton label="Next" icon={['chevron_right', 'chevron.right']} onPress={() => step(1)} />
    </>
  );
  const views = <Segmented size="small" accessibilityLabel="View" options={VIEWS} value={view} onChange={setView} />;
  const other = view === 'month' ? 'week' : 'month';
  const header = (
    <PageHeader
      // The phone says the year on the line under the title; a narrow PC window shortens the month.
      title={view === 'month' && phone ? name.split(' ')[0] : view === 'month' && bleed && room < 720 ? shortMonth(`${month}-01`) : name}
      barName={name}
      tools={
        <>
          {arrows}
          {bleed && views}
        </>
      }
      toolsOver
      facts={bleed && view === 'month' ? undefined : subtitle}
      action={{
        label: 'New event',
        icon: <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' } as never} tintColor="#ffffff" size={18} />,
        onPress: () => onNewEvent(selected),
        phone: { in: 'new', name: 'Event', icon: ['calendar_month', 'calendar'] },
      }}
      links={[
        {
          label: 'Filter',
          onPress: () => setFiltering(!filtering),
          phone: { in: 'top', icon: ['filter_list', 'line.3.horizontal.decrease'] },
          phoneOnly: true,
        },
        ...(phone
          ? [
              {
                label: 'Today',
                onPress: goToday,
                phone: { in: 'menu', icon: ['today', 'calendar'] },
                phoneOnly: true,
              } satisfies PageAction,
              {
                label: other === 'week' ? 'Show the week' : 'Show the month',
                onPress: () => setView(other),
                phone: { in: 'menu', icon: other === 'week' ? ['view_week', 'rectangle.split.3x1'] : ['calendar_month', 'calendar'] },
                phoneOnly: true,
              } satisfies PageAction,
            ]
          : []),
      ]}
    >
      {compact ? null : (
        <>
          {!onSheet && goBack}
          <Button label="Today" variant="secondary" onPress={goToday} />
          {!onSheet && goOn}
          {views}
        </>
      )}
    </PageHeader>
  );
  const noteLine = note && <Text style={[t.type.small, { color: t.onWall2 }]}>{note}</Text>;
  const filterRow = filters && (
    <View style={styles.filterRow}>
      <Filters strip={phone} chosen={area}>
        {/* Areas pick one view; Tasks and Events are on/off, so they sit apart, after a divider. */}
        {AREA_FILTERS.map((a) => (
          <FilterChip
            key={a.id ?? 'all'}
            label={a.name}
            accessibilityLabel={a.id ? `Only ${a.name}` : a.name}
            selected={area === a.id}
            onPress={() => setArea(a.id && area === a.id ? undefined : a.id)}
          />
        ))}
        <View style={[styles.divider, { backgroundColor: t.line }]} />
        <FilterChip label="Tasks" toggle selected={showTasks} onPress={() => setShowTasks(!showTasks)} />
        <FilterChip label="Events" toggle selected={showEvents} onPress={() => setShowEvents(!showEvents)} />
      </Filters>
      {legendRow}
    </View>
  );

  if (bleed)
    return (
      <View {...paper} style={styles.whole}>
        <View style={styles.month}>
          <Column kind="list" width={room}>
            <ScrollView ref={scroll} style={{ scrollbarGutter: 'stable' } as object}>
              <View style={[styles.sheetHead, { gap: t.space.sm }, view === 'week' && { paddingRight: 64 }]}>
                {header}
                {noteLine}
                {filterRow}
              </View>
              <View style={view === 'week' && styles.week}>{grid}</View>
            </ScrollView>
          </Column>
        </View>
        {view === 'month' && (
          <View style={[styles.day, { borderLeftColor: t.line }]}>
            <Column kind="detail" width={DAY_W}>
              <ScrollView style={{ scrollbarGutter: 'stable' } as object} contentContainerStyle={styles.dayPad}>
                {dayPanel}
              </ScrollView>
            </Column>
          </View>
        )}
      </View>
    );
  return (
    <PageScroll {...paper} ref={scroll} contentContainerStyle={[styles.content, { gap: t.space.md }]}>
      {header}
      {noteLine}
      {filterRow}
      {wide && view === 'month' ? (
        <View style={[styles.split, { gap: t.space.md }]}>
          {grid}
          <View style={{ width: width >= THREE_COLUMNS ? 320 : 250 }}>{dayPanel}</View>
        </View>
      ) : (
        <>
          {grid}
          {view === 'month' && dayPanel}
        </>
      )}
    </PageScroll>
  );
}

const VIEWS = [
  { value: 'month', label: 'Month' },
  { value: 'week', label: 'Week' },
] as const;

/** On a phone page one row that swipes, else rows that wrap. */
function Filters({ strip, chosen, children }: { strip: boolean; chosen?: string; children: ReactNode }) {
  if (!strip) return <View style={styles.chips}>{children}</View>;
  return (
    <View style={styles.strip}>
      <FilterStrip chosen={chosen}>{children}</FilterStrip>
    </View>
  );
}

/** The area filters (owner: All areas, All but Work, then each calendar area; no Church or Health). */
const AREA_FILTERS: { id: string | undefined; name: string }[] = [
  { id: undefined, name: 'All areas' },
  { id: NOT_WORK, name: 'All but Work' },
  ...CALENDAR_AREAS.map((a) => ({ id: a.id, name: a.name })),
];

const styles = StyleSheet.create({
  // maxWidth: on very wide windows the calendar stays compact and centred.
  content: { padding: 16, paddingBottom: 120, width: '100%', maxWidth: PAGE_MAX, alignSelf: 'center' }, // clear of the phone's floating bar
  whole: { flex: 1, flexDirection: 'row' },
  month: { flex: 1, minWidth: 0 },
  // Over the grid: the header's menus hang into it.
  sheetHead: { paddingTop: 16, paddingLeft: 16, paddingRight: 6, paddingBottom: 12, zIndex: 20 },
  week: { paddingLeft: 16, paddingRight: 6, paddingBottom: 32 },
  day: { width: DAY_W, borderLeftWidth: 1 },
  dayPad: { paddingTop: 18, paddingLeft: 16, paddingRight: 6, paddingBottom: 32 },
  filterRow: { zIndex: 20, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  strip: { width: '100%', zIndex: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', flexShrink: 1, maxWidth: '100%' },
  divider: { width: StyleSheet.hairlineWidth * 2, height: 24, marginHorizontal: 6 },
  split: { flexDirection: 'row', alignItems: 'flex-start' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  swatch: { width: 7, height: 7, borderRadius: 4 },
});
