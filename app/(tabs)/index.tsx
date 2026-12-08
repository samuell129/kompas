// Home (spec 8.2): the greeting and clock, the capture box, then the calendar, habits, ongoing,
// God, areas and collections cards. PC: a three-column grid like docs/mockups/home2-pc.png;
// phone: one column like home2-iphone.png.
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
import { AreasSection, CollectionsCard, GodCard, HabitsHomeCard, OngoingCard } from '@/src/home/HomeCards';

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

  const calendar = <CalendarCard todayKey={todayKey} onOpen={open} />;
  const habits = <HabitsHomeCard todayKey={todayKey} />;
  const ongoing = <OngoingCard year={now.getFullYear()} onOpen={open} />;
  const god = <GodCard todayKey={todayKey} wide={wide} onOpen={open} />;

  return (
    <TabScreen header={<HomeHeader now={now} name={name} inboxCount={inboxCount} wide={wide} onOpen={open} />}>
      <ScrollView contentContainerStyle={[styles.content, gap]} keyboardShouldPersistTaps="handled">
        <CaptureBox autoFocus />
        {wide ? (
          <View style={[styles.columns, gap]}>
            <View style={styles.column}>{calendar}</View>
            <View style={styles.column}>{habits}</View>
            <View style={[styles.column, gap]}>
              {ongoing}
              {god}
            </View>
          </View>
        ) : (
          <>
            {calendar}
            {habits}
            {ongoing}
            {god}
          </>
        )}
        <AreasSection wide={wide} onOpen={open} />
        <CollectionsCard wide={wide} onOpen={open} />
      </ScrollView>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 120 },
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0 },
});
