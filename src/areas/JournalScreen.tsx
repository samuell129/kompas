// The journal (spec 8.8; Apple redesign, 24 Dec 2026): the written days as lines, each with its ring, how many habits were
// done and whether the journal was written; under them the last 8 weeks and 6 months with their habit percent and
// whether their review is written. On a wide PC window the chosen day's note stands beside the list.
import type { Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useIndex } from '../data/useIndex';
import { addDays, dayKey, parseKey } from '../days/dates';
import { dayScore, dayStarted } from '../days/dayFields';
import { daysByKey, periodPercent } from '../days/habitStats';
import { useReviewsByKey } from '../reviews/MonthBody';
import { periodOf, shiftPeriod, type Period } from '../reviews/period';
import { reviewWritten } from '../reviews/reviews';
import { useSharedSettings } from '../settings/useSharedSettings';
import { TodayScreen } from '../today/TodayScreen';
import { HabitRing } from '../ui/HabitRing';
import { PageHeader } from '../ui/PageHeader';
import { PageScroll } from '../ui/PageScroll';
import { PAGE_MAX } from '../ui/pageWidth';
import { NavRow, RowGroup } from '../ui/Rows';
import { Split, useSplit } from '../ui/Sheet';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { dayStreak, journalAnswered } from './areaStats';

/** Written days listed until Show all (owner's mockup 2026-12-14). */
const DAYS_SHOWN = 14;
const back = (p: Period, n: number) => Array.from({ length: n }, (_, i) => shiftPeriod(p, -i));
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

export function JournalScreen({
  day,
  onDay = () => undefined,
  onOpen,
}: {
  /** The day beside the list; today without one. */
  day?: string;
  onDay?: (day: string) => void;
  onOpen: (href: Href) => void;
}) {
  const t = useTheme();
  const split = useSplit();
  const today = dayKey(useNow(60_000));
  const { habits, journalQuestions } = useSharedSettings();
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const reviews = useReviewsByKey();
  const [all, setAll] = useState(false);

  const started = [...byKey.keys()].filter((k) => k < today && dayStarted(byKey.get(k) ?? null)).sort((a, b) => b.localeCompare(a));
  // Today is always there: it is the day one writes in.
  const days = [today, ...(all ? started : started.slice(0, DAYS_SHOWN))];
  const week = periodOf('week', today);
  const month = periodOf('month', today);
  const quarter = periodOf('quarter', today);
  const streak = dayStreak(byKey, today);
  const pct30 = periodPercent(
    Array.from({ length: 30 }, (_, i) => addDays(today, i - 29)),
    byKey,
    habits,
  );
  const written = [...started, today];
  const withJournal = written.filter((d) => journalAnswered(byKey.get(d) ?? null, journalQuestions) > 0).length;
  const verses = written.filter((d) => String(byKey.get(d)?.verse ?? '').trim()).length;
  const show = (d: string) => (split ? onDay(d) : onOpen(`/day/${d}` as Href));
  const review = (p: Period) => () => onOpen(`/review/${p.key}` as Href);

  const dayName = (d: string) =>
    parseKey(d)
      .toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        ...(d.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
      })
      .replace(',', '');

  const dayRow = (d: string) => {
    const fields = byKey.get(d) ?? null;
    const score = dayScore(fields, habits, d);
    return (
      <NavRow
        key={d}
        id={d}
        left={<HabitRing habits={habits} day={d} fields={fields} size={32} stroke={4} />}
        title={d === today ? 'Today' : dayName(d)}
        sub={`${score.done} of ${score.total} habits${journalAnswered(fields, journalQuestions) ? ', journal written' : ''}`}
        label={`Open ${dayName(d)}`}
        onPress={() => show(d)}
      />
    );
  };
  const periodRow = (p: Period, prefix: string, label: string) => {
    const pct = periodPercent(p.days, byKey, habits);
    return (
      <NavRow
        key={p.key}
        testID={`${prefix}-${p.key}`}
        title={label}
        sub={reviewWritten(reviews.get(p.key) ?? null) ? 'Review written' : undefined}
        value={pct === null ? undefined : `${pct} %`}
        label={`Open ${p.label}`}
        onPress={review(p)}
      />
    );
  };

  const list = (
    <PageScroll contentContainerStyle={split ? { gap: t.space.sm } : [styles.content, { gap: t.space.md }]}>
      <PageHeader
        title="Journal"
        facts={streak > 1 ? `${streak} days in a row` : undefined}
        links={
          split
            ? [
                { label: 'This week', onPress: review(week), phone: { in: 'menu', icon: ['view_week', 'calendar'] } },
                { label: 'This month', onPress: review(month), phone: { in: 'menu', icon: ['calendar_month', 'calendar'] } },
                { label: 'This quarter', onPress: review(quarter), phone: { in: 'menu', icon: ['date_range', 'calendar'] } },
              ]
            : undefined
        }
      />
      {!split && (
        <RowGroup>
          <NavRow title="This week" value={week.label.split(', ')[0]} onPress={review(week)} />
          <NavRow title="This month" value={month.label} onPress={review(month)} />
          <NavRow title="This quarter" value={quarter.label} onPress={review(quarter)} />
        </RowGroup>
      )}
      <RowGroup title={split ? undefined : 'Days'} testID="journal-days">
        {days.map(dayRow)}
        {!all && started.length > DAYS_SHOWN && <NavRow title={`Show all ${started.length + 1} days`} onPress={() => setAll(true)} />}
      </RowGroup>
      <Text style={[styles.sums, { color: t.onWall2 }]}>
        {[pct30 === null ? null : `${pct30} % of habits in 30 days`, `${plural(withJournal, 'day')} with journal`, plural(verses, 'verse')]
          .filter(Boolean)
          .join(', ')}
      </Text>
      <RowGroup title="Weeks">{back(week, 8).map((w) => periodRow(w, 'journal-week', w.label.split(', ')[0]))}</RowGroup>
      <RowGroup title="Months">{back(month, 6).map((m) => periodRow(m, 'journal-month', m.label))}</RowGroup>
    </PageScroll>
  );
  if (!split) return list;
  const open = day ?? today;
  return (
    <Split
      selected={open}
      list={list}
      detail={
        <TodayScreen
          dateKey={open}
          onGo={onDay}
          onOpenTask={(id) => onOpen(`/task/${id}` as Href)}
          onOpenEvent={(cal, id) => onOpen(`/event/${encodeURIComponent(cal)}/${encodeURIComponent(id)}` as Href)}
          onNewEvent={() => onOpen(`/event/new?date=${open}` as Href)}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  sums: { fontSize: 14, paddingHorizontal: 4 },
});
