// Home (spec 8.2): the greeting and clock, the capture box, then the calendar, habits, ongoing,
// areas and collections cards. PC: three columns of equal height (calendar | habits | ongoing
// over areas) once the content is at least THREE_COLUMNS wide, two rows of two below that (the
// calendar's weekday names ran together at 900 px), so no card leaves a gap; phone: one column.
import { useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useNotes } from '@/src/notes/useNotes';
import { useSharedSettings } from '@/src/settings/useSharedSettings';
import { dayKey } from '@/src/days/dates';
import { useTheme } from '@/src/ui/useTheme';
import { TabScreen } from '@/src/ui/TabScreen';
import { CaptureBox } from '@/src/ui/CaptureBox';
import { SIDEBAR_MIN_WIDTH } from '@/src/ui/GlassTabBar';
import { useNow } from '@/src/ui/useNow';
import { HomeHeader } from '@/src/home/HomeHeader';
import { CalendarCard } from '@/src/home/CalendarCard';
import { AreasCard, CollectionsCard, HabitsHomeCard, OngoingCard } from '@/src/home/HomeCards';

/** Content width (without the sidebar) from which the top row fits three columns. */
const THREE_COLUMNS = 1100;

export default function HomeScreen() {
  const t = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { name } = useSharedSettings();
  const inboxCount = useNotes('inbox').length;
  const now = useNow(60_000);
  const todayKey = dayKey(now);
  const wide = width >= SIDEBAR_MIN_WIDTH;
  const open = (href: Href) => router.push(href);
  const gap = { gap: t.space.md };
  const [contentWidth, setContentWidth] = useState(0);
  const three = contentWidth >= THREE_COLUMNS;

  const ongoing = <OngoingCard year={now.getFullYear()} onOpen={open} />;

  return (
    <TabScreen header={<HomeHeader now={now} name={name} inboxCount={inboxCount} wide={wide} onOpen={open} />}>
      <ScrollView
        contentContainerStyle={[styles.content, gap]}
        keyboardShouldPersistTaps="handled"
        onLayout={(e) => setContentWidth(e.nativeEvent.layout.width)}
      >
        <CaptureBox autoFocus />
        {wide && !three ? (
          <>
            <View style={[styles.columns, gap]}>
              <View style={styles.column}>
                <CalendarCard todayKey={todayKey} onOpen={open} fill />
              </View>
              <View style={styles.column}>
                <HabitsHomeCard todayKey={todayKey} fill />
              </View>
            </View>
            <View style={[styles.columns, gap]}>
              <View style={styles.column}>{ongoing}</View>
              <View style={styles.column}>
                <AreasCard onOpen={open} fill />
              </View>
            </View>
          </>
        ) : wide ? (
          <View style={[styles.columns, gap]}>
            <View style={styles.column}>
              <CalendarCard todayKey={todayKey} onOpen={open} fill />
            </View>
            <View style={styles.column}>
              <HabitsHomeCard todayKey={todayKey} fill />
            </View>
            <View style={[styles.column, gap]}>
              {ongoing}
              <AreasCard onOpen={open} fill />
            </View>
          </View>
        ) : (
          <>
            <CalendarCard todayKey={todayKey} onOpen={open} />
            <HabitsHomeCard todayKey={todayKey} />
            {ongoing}
            <AreasCard onOpen={open} />
          </>
        )}
        <CollectionsCard wide={wide} onOpen={open} />
      </ScrollView>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 120 },
  columns: { flexDirection: 'row', alignItems: 'stretch' },
  column: { flex: 1, minWidth: 0 },
});
