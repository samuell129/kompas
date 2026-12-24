// The daily note, for any day (spec 8.3; Apple redesign, 24 Dec 2026): the habits, the day's tasks and events, the verse,
// the journal questions and "On this day", saving into days/<date>.md as you tick and type. Opening a day writes nothing;
// the file appears with the first tick or typed letter. PC: three columns; the phone and beside the Journal's list: one.
import { useContext } from 'react';
import { PageHeader, type PageAction } from '../ui/PageHeader';
import { StyleSheet, View } from 'react-native';
import { useWindowSize } from '../ui/useWindowSize';
import { addDays, dayKey, parseKey } from '../days/dates';
import { activeHabits } from '../days/dayFields';
import { useDayFields, useDayWriter } from '../days/useDay';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useNewTask } from '../tasks/NewTask';
import { OnSheetContext, useTheme } from '../ui/appearance';
import { Button } from '../ui/controls';
import { Columns } from '../ui/Columns';
import { TextButton } from '../ui/SectionTitle';
import { SPLIT_MIN } from '../ui/Sheet';
import { useNow } from '../ui/useNow';
import { AgendaCard, HabitsCard, JournalCard, VerseCard } from './cards';
import { OnThisDayCard } from './OnThisDayCard';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { RoundButton, usePhoneTop } from '../ui/phoneTop';
import { usePaper } from '../ui/paper';

const say = (key: string, o: Intl.DateTimeFormatOptions) => parseKey(key).toLocaleDateString('en-GB', o).replace(',', '');

export function TodayScreen({
  dateKey,
  onGo,
  onOpenTask = () => undefined,
  onOpenEvent,
  onNewEvent = () => undefined,
  onJournal,
}: {
  dateKey: string;
  onGo: (key: string) => void;
  onOpenTask?: (id: string) => void;
  onOpenEvent?: (calendarId: string, id: string) => void;
  onNewEvent?: () => void;
  /** Left out beside the Journal's own list. */
  onJournal?: () => void;
}) {
  const t = useTheme();
  const phone = usePhoneTop() !== null;
  const onSheet = useContext(OnSheetContext);
  const { width } = useWindowSize();
  const todayKey = dayKey(useNow(60_000));
  const { habits, vitamins, journalQuestions } = useSharedSettings();
  const fields = useDayFields(dateKey);
  const writer = useDayWriter(dateKey);
  const newTask = useNewTask();
  const isToday = dateKey === todayKey;
  const d = { dateKey, fields, writer };
  const year: Intl.DateTimeFormatOptions = dateKey.slice(0, 4) === todayKey.slice(0, 4) ? {} : { year: 'numeric' };

  const wide = width >= SPLIT_MIN;
  const habitsCard = <HabitsCard {...d} habits={habits} vitamins={vitamins} column={wide} />;
  const agenda = <AgendaCard dateKey={dateKey} onOpenTask={onOpenTask} onOpenEvent={onOpenEvent} onNewEvent={onNewEvent} hours={wide} />;
  const verse = <VerseCard {...d} />;
  const journal = activeHabits(habits).some((h) => h.id === 'journal') ? <JournalCard {...d} questions={journalQuestions} /> : null;
  const past = isToday ? <OnThisDayCard todayKey={todayKey} /> : null;

  const inTop = phone || onSheet;
  const go = (by: number) => () => onGo(addDays(dateKey, by));
  const nav = (
    <>
      <RoundButton label="Previous day" icon={['chevron_left', 'chevron.left']} onPress={go(-1)} />
      {phone ? null : inTop ? (
        <TextButton label="Today" onPress={() => onGo(todayKey)} />
      ) : (
        <Button label="Today" variant="secondary" onPress={() => onGo(todayKey)} />
      )}
      <RoundButton label="Next day" icon={['chevron_right', 'chevron.right']} onPress={go(1)} />
      {onJournal && !phone && <RoundButton label="Personal journal" icon={['auto_stories', 'book']} onPress={onJournal} />}
    </>
  );
  const links: PageAction[] = [
    ...(phone && !isToday
      ? [{ label: 'Today', onPress: () => onGo(todayKey), phone: { in: 'menu', icon: ['today', 'calendar'] } } satisfies PageAction]
      : []),
    ...(phone && onJournal
      ? [{ label: 'Personal journal', onPress: onJournal, phone: { in: 'menu', icon: ['auto_stories', 'book'] } } satisfies PageAction]
      : []),
    {
      label: 'New task',
      onPress: () => newTask({ planned: dateKey }, onOpenTask),
      phone: { in: 'new', name: 'Task', icon: ['check_circle', 'checkmark.circle'] },
      phoneOnly: true,
    },
    { label: 'New event', onPress: onNewEvent, phone: { in: 'new', name: 'Event', icon: ['event', 'calendar'] }, phoneOnly: true },
  ];

  const paper = usePaper('whole');
  return (
    <PageScroll {...paper} contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <PageHeader
        title={say(dateKey, phone ? { weekday: 'long' } : { weekday: 'long', day: 'numeric', month: 'long', ...year })}
        barName={say(dateKey, { weekday: 'long', day: 'numeric', month: 'long' })}
        facts={phone ? `${say(dateKey, { day: 'numeric', month: 'long', ...year })}, daily note` : undefined}
        links={links}
        tools={inTop ? nav : undefined}
      >
        {inTop ? null : (
          <View testID="day-nav" style={[styles.nav, { gap: t.space.xs }]}>
            {nav}
          </View>
        )}
      </PageHeader>

      {/* key: moving to another day starts every text box afresh from that day's file. */}
      <View key={dateKey} style={{ gap: t.space.md }}>
        {wide ? (
          <Columns sizes={[236, 1.6, 1]}>
            {habitsCard}
            {agenda}
            <>
              {verse}
              {journal}
              {past}
            </>
          </Columns>
        ) : (
          <>
            {habitsCard}
            {agenda}
            {verse}
            {journal}
            {past}
          </>
        )}
      </View>
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  // Wraps inside the screen width on the phone (owner, 2026-12-14).
  nav: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', flexShrink: 1, maxWidth: '100%' },
});
