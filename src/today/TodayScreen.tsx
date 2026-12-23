// Today, for any day (spec 8.3): the habits, verse, agenda and one card per habit, saving into
// days/<date>.md as you tick and type. Opening a day writes nothing; the file appears with the
// first tick or typed letter. Phone: one column; PC: two columns with the journal across both.
import { PageHeader } from '../ui/PageHeader';
import { Platform, StyleSheet, View } from 'react-native';
import { useWindowSize } from '../ui/useWindowSize';
import { addDays, dayKey, parseKey } from '../days/dates';
import { activeHabits, dayStarted } from '../days/dayFields';
import { useDayFields, useDayWriter } from '../days/useDay';
import { useSharedSettings } from '../settings/useSharedSettings';
import { ArrowButton } from '../ui/ArrowButton';
import { useTheme } from '../ui/appearance';
import { Button } from '../ui/controls';
import { SIDEBAR_MIN_WIDTH, THREE_COLUMNS } from '../ui/GlassTabBar';
import { useNow } from '../ui/useNow';
import { AgendaCard, HabitCard, HabitsCard, JournalCard, VerseCard, VitaminsCard, WorkoutCard } from './cards';
import { OnThisDayCard } from './OnThisDayCard';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { usePhoneTop } from '../ui/phoneTop';

const OWN_CARDS = new Set(['workout', 'vitamins', 'journal']);

function longDate(key: string, todayKey: string): string {
  const d = parseKey(key);
  const sameYear = key.slice(0, 4) === todayKey.slice(0, 4);
  return d
    .toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) })
    .replace(',', '');
}

// Same height and border as the Today pill beside it; the chevron is drawn, so it sits dead centre
// (a text "‹" rides on the font's baseline and lands low and off to one side).
const NAV_SIZE = Platform.OS === 'web' ? 38 : 44;

export function TodayScreen({
  dateKey,
  onGo,
  onOpenTask = () => undefined,
  onOpenEvent,
  onNav,
}: {
  dateKey: string;
  onGo: (key: string) => void;
  onOpenTask?: (id: string) => void;
  onOpenEvent?: (calendarId: string, id: string) => void;
  /** Home and Personal journal beside the day buttons (owner's mockup). */
  onNav?: (href: '/' | '/journal') => void;
}) {
  const t = useTheme();
  const phone = usePhoneTop() !== null;
  const { width } = useWindowSize();
  const todayKey = dayKey(useNow(60_000));
  const { habits, vitamins, journalQuestions } = useSharedSettings();
  const fields = useDayFields(dateKey);
  const writer = useDayWriter(dateKey);
  const isToday = dateKey === todayKey;
  const byId = (id: string) => activeHabits(habits).find((h) => h.id === id);
  const d = { dateKey, fields, writer };

  const sub = [longDate(dateKey, todayKey), isToday && 'today', !dayStarted(fields) && 'not started yet'].filter(Boolean).join(', ');

  const wide = width >= SIDEBAR_MIN_WIDTH;
  const gap = { gap: t.space.md };

  const habitsCard = <HabitsCard key="habits" {...d} habits={habits} isToday={isToday} fill={wide} />;
  const verse = <VerseCard key="verse" {...d} />;
  const agenda = (
    <AgendaCard key="agenda" dateKey={dateKey} title={isToday ? 'Today' : 'Agenda'} onOpenTask={onOpenTask} onOpenEvent={onOpenEvent} />
  );
  const past = isToday ? <OnThisDayCard todayKey={todayKey} /> : null;
  const workout = byId('workout') ? <WorkoutCard key="workout" {...d} habit={byId('workout')} fill={wide} /> : null;
  const others = activeHabits(habits)
    .filter((h) => !OWN_CARDS.has(h.id))
    .map((h) => <HabitCard key={h.id} {...d} habit={h} fill={wide} />);
  const vitaminsCard = byId('vitamins') ? (
    <VitaminsCard key="vitamins" {...d} habit={byId('vitamins')} vitamins={vitamins} fill={wide} />
  ) : null;
  const journal = byId('journal') ? (
    <JournalCard
      key="journal"
      {...d}
      habit={byId('journal')}
      questions={journalQuestions}
      columns={width >= THREE_COLUMNS ? 3 : wide ? 2 : 1}
    />
  ) : null;
  // The habit cards three to a row on a wide window, each row as tall as its tallest card.
  const habitCards = [workout, ...others, vitaminsCard].filter(Boolean);
  const perRow = width >= THREE_COLUMNS ? 3 : 2;

  return (
    <PageScroll contentContainerStyle={[styles.content, gap]} keyboardShouldPersistTaps="handled">
      <PageHeader
        title="Daily note"
        facts={sub}
        links={
          onNav && [
            {
              label: 'Personal journal',
              onPress: () => onNav('/journal'),
              phone: { in: 'menu', icon: ['auto_stories', 'book'] },
              phoneOnly: true,
            },
          ]
        }
      >
        <View testID="day-nav" style={[styles.nav, { gap: t.space.xs }]}>
          <ArrowButton dir="left" label="Previous day" size={NAV_SIZE} onPress={() => onGo(addDays(dateKey, -1))} />
          <Button label="Today" variant="secondary" onPress={() => onGo(todayKey)} />
          <ArrowButton dir="right" label="Next day" size={NAV_SIZE} onPress={() => onGo(addDays(dateKey, 1))} />
          {onNav && !phone && (
            <>
              <Button label="Home" variant="secondary" onPress={() => onNav('/')} />
              <Button label="Personal journal" variant="secondary" onPress={() => onNav('/journal')} />
            </>
          )}
        </View>
      </PageHeader>

      {/* key: moving to another day starts every text box afresh from that day's file. */}
      <View key={dateKey} style={gap}>
        {wide ? (
          <>
            <View style={[styles.columns, gap]}>
              <View style={styles.column}>{habitsCard}</View>
              <View style={[styles.column, { flex: 2 }, gap]}>
                {verse}
                {agenda}
                {past}
              </View>
            </View>
            <View style={styles.grid}>
              {habitCards.map((c, i) => (
                <View key={i} style={[styles.cell, { width: `${100 / perRow}%` }]}>
                  {c}
                </View>
              ))}
            </View>
            {journal}
          </>
        ) : (
          <>
            {habitsCard}
            {verse}
            {agenda}
            {past}
            {workout}
            {others}
            {vitaminsCard}
            {journal}
          </>
        )}
      </View>
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between' },
  titles: { flexShrink: 1, gap: 2 },
  sub: { fontSize: 15, fontWeight: '600' },
  // Wraps inside the screen width on the phone (owner, 2026-12-14).
  nav: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', flexShrink: 1, maxWidth: '100%' },
  columns: { flexDirection: 'row', alignItems: 'stretch' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', margin: -8 },
  cell: { padding: 8 },
  column: { flex: 1, minWidth: 0 },
});
