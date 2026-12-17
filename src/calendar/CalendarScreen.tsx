// The Calendar tab (spec 8.10): month or week, Google events beside dated tasks, holidays, area and
// kind filters, a legend of the shown calendars, and the chosen day's panel.
import { useAreaParam } from '../areas/useAreaParam';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { useFocusEffect } from 'expo-router';
import { onShortcut } from '../ui/shortcuts';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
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
import { SIDEBAR_MIN_WIDTH } from '../ui/GlassTabBar';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { DayPanel } from './DayPanel';
import { eventDays } from './event';
import { monthsCovering, useCalendarList, useMonthEvents, type EventsStatus } from './EventsProvider';
import { NOT_WORK, areaMatches, dayItems, type DayFilter, type DayItem } from './layout';
import { MonthView } from './MonthView';
import { WeekView, weekRange } from './WeekView';
import { PAGE_MAX } from '@/src/ui/pageWidth';

export interface CalendarNav {
  onOpenTask: (id: string) => void;
  onOpenEvent: (calendarId: string, eventId: string) => void;
  onNewEvent: (day: string) => void;
}

type View_ = 'month' | 'week';

const monthLabel = (day: string) => parseKey(day).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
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
  const t = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= SIDEBAR_MIN_WIDTH;
  const now = useNow(60_000);
  const today = dayKey(now);
  const [view, setView] = useState<View_>('month');
  const [anchor, setAnchor] = useState(today);
  const [selected, setSelected] = useState(today);
  const [area, setArea] = useAreaParam(initialArea, [...CALENDAR_AREAS, { id: NOT_WORK }]);
  const [showTasks, setShowTasks] = useState(true);
  const [showEvents, setShowEvents] = useState(true);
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
  const subtitle =
    view === 'month'
      ? `${count === 1 ? '1 event' : `${count} events`} this month`
      : `${weekRange(rows[0].days)} · ${count === 1 ? '1 event' : `${count} events`} · ${taskCount === 1 ? '1 task' : `${taskCount} tasks`}`;

  // Phone week: its day cards sit on the wallpaper themselves (owner's mockup 2026-12-14), no card around them.
  const Frame = !wide && view === 'week' ? View : GlassCard;
  const grid = (
    <Frame style={{ gap: t.space.sm, flex: wide ? 1 : undefined }} onLayout={(e) => (gridY.current = e.nativeEvent.layout.y)}>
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
  const dayPanel = (
    <DayPanel
      day={selected}
      items={itemsOf(selected)}
      now={now}
      onOpen={open}
      onAddTask={addTask}
      onNewEvent={onNewEvent}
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

  return (
    <ScrollView ref={scroll} contentContainerStyle={[styles.content, { gap: t.space.md }]}>
      <View style={[styles.head, { gap: t.space.sm }]}>
        <View style={{ flexShrink: 1 }}>
          <Text accessibilityRole="header" style={[t.type.largeTitle, { color: t.onWall }]}>
            {view === 'month' ? monthLabel(`${month}-01`) : `Week ${isoWeek(parseKey(rows[0].days[0]))}`}
          </Text>
          <Text style={[styles.subtitle, { color: t.onWall2 }]}>{subtitle}</Text>
        </View>
        <View style={[styles.buttons, { gap: t.space.sm }]}>
          <ArrowButton dir="left" label="Previous" size={36} onPress={() => step(-1)} />
          <Button label="Today" variant="secondary" onPress={goToday} />
          <ArrowButton dir="right" label="Next" size={36} onPress={() => step(1)} />
          <Segmented
            size="small"
            tone="plain"
            accessibilityLabel="View"
            options={[
              { value: 'month', label: 'Month' },
              { value: 'week', label: 'Week' },
            ]}
            value={view}
            onChange={setView}
          />
          <Button
            label="New event"
            icon={<SymbolView name={{ ios: 'plus', android: 'add', web: 'add' } as never} tintColor="#ffffff" size={18} />}
            onPress={() => onNewEvent(selected)}
          />
        </View>
      </View>

      {note && <Text style={[t.type.small, { color: t.onWall2 }]}>{note}</Text>}

      <View style={styles.filterRow}>
        <View style={styles.chips}>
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
        </View>
        {legendRow}
      </View>

      {wide && view === 'month' ? (
        <View style={[styles.split, { gap: t.space.md }]}>
          {grid}
          <View style={styles.panel}>{dayPanel}</View>
        </View>
      ) : (
        <>
          {grid}
          {view === 'month' && dayPanel}
        </>
      )}
    </ScrollView>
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
  head: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap' },
  subtitle: { fontSize: 15, fontWeight: '500', marginTop: 2 },
  // maxWidth lets the buttons wrap inside the row on a phone instead of running off the screen.
  buttons: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', maxWidth: '100%' },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', flexShrink: 1, maxWidth: '100%' },
  divider: { width: StyleSheet.hairlineWidth * 2, height: 24, marginHorizontal: 6 },
  split: { flexDirection: 'row', alignItems: 'flex-start' },
  panel: { width: 320 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  swatch: { width: 7, height: 7, borderRadius: 4 },
});
