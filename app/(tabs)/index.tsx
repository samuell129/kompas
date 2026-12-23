// Home (spec 8.2; A3 Gallery, 22 Dec 2026): the greeting and clock, then the cards in the order and with the
// ones hidden that Edit Home saved (src/home/homeLayout). Phone: one column. PC, from TWO_COLUMNS:
// Ongoing, Areas and Collections as pictures on the left, the calendar on the right.
// A card with nothing in it is one line with the action that fills it.
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useWindowSize } from '@/src/ui/useWindowSize';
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
import { AreasShelf, CollectionsShelf, OneLineCard, OngoingShelf, useOngoingCounts } from '@/src/home/HomeCards';
import { HOME_CARD_NAMES, homeColumns, sameSide, type HomeCardId, type HomeLayout } from '@/src/home/homeLayout';
import { moveCard, toggleHidden } from '@/src/ui/cardLayout';
import { EditFrame, HiddenCard } from '@/src/ui/EditFrame';
import { useNewTask } from '@/src/tasks/NewTask';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '@/src/ui/PageScroll';

/** From this window width; below it the pictures and the calendar would be too narrow side by side. */
const TWO_COLUMNS = 1060;
/** Room for Ongoing's three pictures and the two Areas in one row. */
const PAIR = 600;

export default function HomeScreen() {
  const t = useTheme();
  const router = useRouter();
  const { width } = useWindowSize();
  const { name, homeLayout } = useSharedSettings();
  const settings = useSettings();
  const newTask = useNewTask();
  const inboxCount = useNotes('inbox').length;
  const now = useNow(60_000);
  const todayKey = dayKey(now);
  const year = now.getFullYear();
  const wide = width >= SIDEBAR_MIN_WIDTH;
  const open = (href: Href) => router.push(href);
  const gap = { gap: t.space.md };
  const columns = width >= TWO_COLUMNS ? 2 : 1;
  const [editing, setEditing] = useState(false);
  const change = (fn: (l: HomeLayout) => HomeLayout) => {
    void settings.update((cur) => ({ homeLayout: fn(cur.homeLayout) })).catch((e) => console.warn('Saving Home layout failed', e));
  };

  // With nothing in it Ongoing shrinks to one line. The others always have something.
  const ongoingEmpty = useOngoingCounts(year).empty;
  const shrunk = new Set<HomeCardId>();
  if (ongoingEmpty) shrunk.add('ongoing');

  const full = (id: HomeCardId, beside: boolean): ReactNode => {
    switch (id) {
      case 'calendar':
        return <CalendarCard todayKey={todayKey} onOpen={open} />;
      case 'ongoing':
        return <OngoingShelf year={year} onOpen={open} />;
      case 'areas':
        return <AreasShelf onOpen={open} beside={beside} />;
      case 'collections':
        return <CollectionsShelf wide={width >= PAIR} onOpen={open} />;
    }
  };
  const card = (id: HomeCardId, beside = false) => {
    if (homeLayout.hidden.includes(id))
      return <HiddenCard key={id} name={HOME_CARD_NAMES[id]} onShow={() => change((l) => toggleHidden(l, id))} />;
    const body = shrunk.has(id) ? (
      <OneLineCard title="Ongoing" text="Nothing open." action="New task" onPress={() => newTask()} />
    ) : (
      full(id, beside)
    );
    if (!editing) return <View key={id}>{body}</View>;
    return (
      <EditFrame
        key={id}
        name={HOME_CARD_NAMES[id]}
        vertical
        // Beside the pictures the calendar is alone on its side.
        onMove={
          columns === 2 && id === 'calendar'
            ? undefined
            : (by) => change((l) => moveCard(l, id, by, (other) => columns === 2 && !sameSide(id, other)))
        }
        onHide={() => change((l) => toggleHidden(l, id))}
      >
        {body}
      </EditFrame>
    );
  };
  const sides = homeColumns(homeLayout, { columns, pair: width >= PAIR, shrunk, editing });
  // Ongoing has three pictures and Areas two: all five as wide as each other.
  const rowOf = (row: HomeCardId[]) =>
    row.length === 1 ? (
      card(row[0])
    ) : (
      <View key={row.join()} style={styles.columns}>
        {row.map((id) => (
          <View key={id} style={id === 'ongoing' ? styles.three : styles.two}>
            {card(id, true)}
          </View>
        ))}
      </View>
    );

  return (
    <TabScreen
      title="Home"
      header={<HomeHeader now={now} name={name} inboxCount={inboxCount} wide={wide} onOpen={open} editing={editing} onEdit={setEditing} />}
    >
      <PageScroll contentContainerStyle={[styles.content, gap]} keyboardShouldPersistTaps="handled">
        <SignedOutCard onSignIn={() => open('/settings' as Href)} />
        {sides.length < 2 ? (
          sides[0]?.map(rowOf)
        ) : (
          <View style={[styles.columns, { gap: 24 }]}>
            <View style={[styles.left, gap]}>{sides[0].map(rowOf)}</View>
            <View style={[styles.right, gap]}>{sides[1].map(rowOf)}</View>
          </View>
        )}
      </PageScroll>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 0, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  left: { flex: 7, minWidth: 0 },
  right: { flex: 5, minWidth: 0 },
  three: { flex: 3, minWidth: 0 },
  two: { flex: 2, minWidth: 0 },
});
