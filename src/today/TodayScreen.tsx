// Today, for any day (spec 8.3): the habits, verse, agenda and one card per habit, saving into
// days/<date>.md as you tick and type. Opening a day writes nothing; the file appears with the
// first tick or typed letter. Phone: one column; PC: two columns with the journal across both.
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { addDays, dayKey, parseKey } from '../days/dates';
import { activeHabits, dayStarted } from '../days/dayFields';
import { useDayFields, useDayWriter } from '../days/useDay';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useTheme } from '../ui/appearance';
import { Button } from '../ui/controls';
import { SIDEBAR_MIN_WIDTH } from '../ui/GlassTabBar';
import { useNow } from '../ui/useNow';
import { AgendaCard, HabitCard, HabitsCard, JournalCard, VerseCard, VitaminsCard, WorkoutCard } from './cards';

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

function RoundButton({ label, dir, onPress }: { label: string; dir: 'left' | 'right'; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.round,
        { backgroundColor: t.solid ? t.solidCard : t.glass2, borderColor: t.line },
        pressed && { opacity: 0.6 },
      ]}
    >
      <Svg width={14} height={14} viewBox="0 0 14 14">
        <Path
          d={dir === 'left' ? 'M8.5 2.5 L4 7 L8.5 11.5' : 'M5.5 2.5 L10 7 L5.5 11.5'}
          stroke={t.ink}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    </Pressable>
  );
}

export function TodayScreen({
  dateKey,
  onGo,
  onOpenTask = () => undefined,
  onOpenEvent,
}: {
  dateKey: string;
  onGo: (key: string) => void;
  onOpenTask?: (id: string) => void;
  onOpenEvent?: (calendarId: string, id: string) => void;
}) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const todayKey = dayKey(useNow(60_000));
  const { habits, vitamins, journalQuestions } = useSharedSettings();
  const fields = useDayFields(dateKey);
  const writer = useDayWriter(dateKey);
  const isToday = dateKey === todayKey;
  const byId = (id: string) => activeHabits(habits).find((h) => h.id === id);
  const d = { dateKey, fields, writer };

  const sub = [longDate(dateKey, todayKey), isToday && 'today', !dayStarted(fields) && 'not started yet'].filter(Boolean).join(' · ');

  const habitsCard = <HabitsCard key="habits" {...d} habits={habits} isToday={isToday} />;
  const verse = <VerseCard key="verse" {...d} />;
  const agenda = <AgendaCard key="agenda" dateKey={dateKey} onOpenTask={onOpenTask} onOpenEvent={onOpenEvent} />;
  const workout = byId('workout') ? <WorkoutCard key="workout" {...d} habit={byId('workout')} /> : null;
  const others = activeHabits(habits)
    .filter((h) => !OWN_CARDS.has(h.id))
    .map((h) => <HabitCard key={h.id} {...d} habit={h} />);
  const vitaminsCard = byId('vitamins') ? <VitaminsCard key="vitamins" {...d} habit={byId('vitamins')} vitamins={vitamins} /> : null;
  const journal = byId('journal') ? <JournalCard key="journal" {...d} habit={byId('journal')} questions={journalQuestions} /> : null;

  const wide = width >= SIDEBAR_MIN_WIDTH;
  const gap = { gap: t.space.md };

  return (
    <ScrollView contentContainerStyle={[styles.content, gap]} keyboardShouldPersistTaps="handled">
      <View style={[styles.head, { gap: t.space.sm }]}>
        <View style={styles.titles}>
          <Text accessibilityRole="header" style={[t.type.largeTitle, { color: t.onWall }]}>
            Daily note
          </Text>
          <Text style={[styles.sub, { color: t.onWall2 }]}>{sub}</Text>
        </View>
        <View style={[styles.nav, { gap: t.space.xs }]}>
          <RoundButton label="Previous day" dir="left" onPress={() => onGo(addDays(dateKey, -1))} />
          <Button label="Today" variant="secondary" onPress={() => onGo(todayKey)} />
          <RoundButton label="Next day" dir="right" onPress={() => onGo(addDays(dateKey, 1))} />
        </View>
      </View>

      {/* key: moving to another day starts every text box afresh from that day's file. */}
      <View key={dateKey} style={gap}>
        {wide ? (
          <>
            <View style={[styles.columns, gap]}>
              <View style={[styles.column, gap]}>
                {habitsCard}
                {workout}
                {vitaminsCard}
              </View>
              <View style={[styles.column, gap]}>
                {verse}
                {agenda}
                {others}
              </View>
            </View>
            {journal}
          </>
        ) : (
          <>
            {habitsCard}
            {verse}
            {agenda}
            {workout}
            {others}
            {vitaminsCard}
            {journal}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: 1100, width: '100%', alignSelf: 'center' },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between' },
  titles: { flexShrink: 1, gap: 2 },
  sub: { fontSize: 15, fontWeight: '600' },
  nav: { flexDirection: 'row', alignItems: 'center' },
  round: {
    width: NAV_SIZE,
    height: NAV_SIZE,
    borderRadius: NAV_SIZE / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0 },
});
