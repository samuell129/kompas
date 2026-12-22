// Home (spec 8.2): the greeting and clock, then the cards — Calendar, Habits, Ongoing, Areas and
// Collections — in the order and with the ones hidden that Edit Home saved (Phase 5, option A,
// docs/mockups/dashboards.png; src/home/homeLayout). PC: three columns of equal height once the content
// is at least THREE_COLUMNS wide (cards past the third stack in the last column), rows of two below that
// (the calendar's weekday names ran together at 900 px), so no card leaves a gap; phone: one column.
// A card with nothing in it is one line with the action that fills it.
import { useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useNotes } from '@/src/notes/useNotes';
import { useSettings } from '@/src/notes/NotesContext';
import { useSharedSettings } from '@/src/settings/useSharedSettings';
import { dayKey } from '@/src/days/dates';
import { useTheme } from '@/src/ui/useTheme';
import { TabScreen } from '@/src/ui/TabScreen';
import { SIDEBAR_MIN_WIDTH } from '@/src/ui/GlassTabBar';
import { useNow } from '@/src/ui/useNow';
import { HomeHeader } from '@/src/home/HomeHeader';
import { SignedOutCard } from '@/src/home/SignedOutCard';
import { CalendarCard } from '@/src/home/CalendarCard';
import { AreasCard, CollectionsCard, HabitsHomeCard, OneLineCard, OngoingCard, useOngoingCounts } from '@/src/home/HomeCards';
import { HOME_CARD_NAMES, homeBlocks, type HomeCardId, type HomeLayout } from '@/src/home/homeLayout';
import { moveCard, toggleHidden } from '@/src/ui/cardLayout';
import { EditFrame, HiddenCard } from '@/src/ui/EditFrame';
import { useNewTask } from '@/src/tasks/NewTask';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '@/src/ui/PageScroll';

/** Window width from which the top row has three columns, as on the daily note. */
const THREE_COLUMNS = 1100;

export default function HomeScreen() {
  const t = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { name, habits, homeLayout } = useSharedSettings();
  const settings = useSettings();
  const newTask = useNewTask();
  const inboxCount = useNotes('inbox').length;
  const now = useNow(60_000);
  const todayKey = dayKey(now);
  const year = now.getFullYear();
  const wide = width >= SIDEBAR_MIN_WIDTH;
  const open = (href: Href) => router.push(href);
  const gap = { gap: t.space.md };
  const columns = !wide ? 1 : width >= THREE_COLUMNS ? 3 : 2;
  const [editing, setEditing] = useState(false);
  const change = (fn: (l: HomeLayout) => HomeLayout) => {
    void settings.update((cur) => ({ homeLayout: fn(cur.homeLayout) })).catch((e) => console.warn('Saving Home layout failed', e));
  };

  // Cards with nothing in them shrink to one line. The calendar, areas and collections always have something.
  const ongoingEmpty = useOngoingCounts(year).empty;
  const shrunk = new Set<HomeCardId>();
  if (ongoingEmpty) shrunk.add('ongoing');
  if (habits.length === 0) shrunk.add('habits');

  const full = (id: HomeCardId, fill: boolean): ReactNode => {
    switch (id) {
      case 'calendar':
        return <CalendarCard todayKey={todayKey} onOpen={open} fill={fill} />;
      case 'habits':
        return <HabitsHomeCard todayKey={todayKey} fill={fill} />;
      case 'ongoing':
        return <OngoingCard year={year} onOpen={open} fill={fill} />;
      case 'areas':
        return <AreasCard onOpen={open} fill={fill} />;
      case 'collections':
        return <CollectionsCard wide={wide} onOpen={open} />;
    }
  };
  const line = (id: HomeCardId): ReactNode =>
    id === 'ongoing' ? (
      <OneLineCard title="Ongoing" text="Nothing open." action="New task" onPress={() => newTask()} />
    ) : (
      <OneLineCard title="Habits" text="No habits yet." action="Add a habit" onPress={() => open('/settings' as Href)} />
    );
  const card = (id: HomeCardId, fill: boolean, body: ReactNode = full(id, fill)) =>
    editing ? (
      <EditFrame
        key={id}
        name={HOME_CARD_NAMES[id]}
        fill={fill}
        vertical={columns === 1}
        onMove={(by) => change((l) => moveCard(l, id, by))}
        onHide={() => change((l) => toggleHidden(l, id))}
      >
        {body}
      </EditFrame>
    ) : (
      <View key={id} style={fill ? { flex: 1 } : undefined}>
        {body}
      </View>
    );

  const blocks = homeBlocks(homeLayout, columns, shrunk, editing);

  return (
    <TabScreen
      title="Home"
      header={<HomeHeader now={now} name={name} inboxCount={inboxCount} wide={wide} onOpen={open} editing={editing} onEdit={setEditing} />}
    >
      <PageScroll contentContainerStyle={[styles.content, gap]} keyboardShouldPersistTaps="handled">
        <SignedOutCard onSignIn={() => open('/settings' as Href)} />
        {blocks.map((b, i) => {
          switch (b.kind) {
            case 'grid':
              return (
                <View key={`g${i}`} style={[styles.columns, gap]}>
                  {b.columns.map((col, c) => (
                    <View key={c} style={[styles.column, gap]}>
                      {col.map((id, k) => card(id, k === col.length - 1))}
                    </View>
                  ))}
                </View>
              );
            case 'rows':
              return b.rows.map((row, r) =>
                columns === 1 ? (
                  card(row[0], false)
                ) : (
                  <View key={`r${i}.${r}`} style={[styles.columns, gap]}>
                    {row.map((id) => (
                      <View key={id} style={styles.column}>
                        {card(id, true)}
                      </View>
                    ))}
                  </View>
                ),
              );
            case 'wide':
              return card(b.id, false);
            case 'line':
              return card(b.id, false, line(b.id));
            case 'hidden':
              return <HiddenCard key={b.id} name={HOME_CARD_NAMES[b.id]} onShow={() => change((l) => toggleHidden(l, b.id))} />;
          }
        })}
      </PageScroll>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 0, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  columns: { flexDirection: 'row', alignItems: 'stretch' },
  column: { flex: 1, minWidth: 0 },
});
