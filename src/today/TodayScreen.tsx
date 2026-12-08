// Today, for any day (spec 8.3): the habits, verse, agenda and one card per habit, saving into
// days/<date>.md as you tick and type. Opening a day writes nothing; the file appears with the
// first tick or typed letter. Phone: one column; PC: two columns with the journal across both.
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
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

function RoundButton({ label, glyph, onPress }: { label: string; glyph: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.round,
        { backgroundColor: t.solid ? t.solidCard : t.glass2, borderColor: t.edge },
        pressed && { opacity: 0.6 },
      ]}>
      <Text style={[styles.glyph, { color: t.ink }]}>{glyph}</Text>
    </Pressable>
  );
}

export function TodayScreen({ dateKey, onGo }: { dateKey: string; onGo: (key: string) => void }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const todayKey = dayKey(useNow(60_000));
  const { habits, vitamins, journalQuestions } = useSharedSettings();
  const fields = useDayFields(dateKey);
  const writer = useDayWriter(dateKey);
  const isToday = dateKey === todayKey;
  const byId = (id: string) => activeHabits(habits).find((h) => h.id === id);
  const d = { dateKey, fields, writer };

  const sub = [longDate(dateKey, todayKey), isToday && 'today', !dayStarted(fields) && 'not started yet']
    .filter(Boolean)
    .join(' · ');

  const habitsCard = <HabitsCard key="habits" {...d} habits={habits} isToday={isToday} />;
  const verse = <VerseCard key="verse" {...d} />;
  const agenda = <AgendaCard key="agenda" />;
  const workout = byId('workout') ? <WorkoutCard key="workout" {...d} habit={byId('workout')} /> : null;
  const others = activeHabits(habits)
    .filter((h) => !OWN_CARDS.has(h.id))
    .map((h) => <HabitCard key={h.id} {...d} habit={h} />);
  const vitaminsCard = byId('vitamins') ? (
    <VitaminsCard key="vitamins" {...d} habit={byId('vitamins')} vitamins={vitamins} />
  ) : null;
  const journal = byId('journal') ? (
    <JournalCard key="journal" {...d} habit={byId('journal')} questions={journalQuestions} />
  ) : null;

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
          <RoundButton label="Previous day" glyph="‹" onPress={() => onGo(addDays(dateKey, -1))} />
          <Button label="Today" variant="secondary" onPress={() => onGo(todayKey)} />
          <RoundButton label="Next day" glyph="›" onPress={() => onGo(addDays(dateKey, 1))} />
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
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyph: { fontSize: 24, lineHeight: 26, fontWeight: '500' },
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0 },
});
