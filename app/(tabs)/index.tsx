// Home (spec 8.2; Apple redesign, 24 Dec 2026): the day, then the cards in the order and with the ones hidden that
// Edit Home saved (src/home/homeLayout). Phone: one column. PC, from TWO_COLUMNS: Ongoing and Areas on the left, the
// calendar on the right, the collections in one row under both. It stays on the wallpaper, not on the white sheet.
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
import { AreasRows, CollectionsShelf, OneLineCard, OngoingRows, useOngoingCounts } from '@/src/home/HomeCards';
import { HOME_CARD_NAMES, homeColumns, sameSide, type HomeCardId, type HomeLayout } from '@/src/home/homeLayout';
import { moveCard, toggleHidden } from '@/src/ui/cardLayout';
import { EditFrame, HiddenCard } from '@/src/ui/EditFrame';
import { useNewTask } from '@/src/tasks/NewTask';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '@/src/ui/PageScroll';
import { ReorderGroup } from '@/src/ui/Reorder';

/** From this window width; below it the lines and the calendar would be too narrow side by side. */
const TWO_COLUMNS = 1060;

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

  const full = (id: HomeCardId): ReactNode => {
    switch (id) {
      case 'calendar':
        return <CalendarCard todayKey={todayKey} onOpen={open} />;
      case 'ongoing':
        return <OngoingRows year={year} onOpen={open} plain={!wide} />;
      case 'areas':
        return <AreasRows onOpen={open} plain={!wide} />;
      case 'collections':
        return <CollectionsShelf wide={columns === 2} onOpen={open} />;
    }
  };
  const card = (id: HomeCardId, first = true, last = true) => {
    if (homeLayout.hidden.includes(id))
      return <HiddenCard key={id} name={HOME_CARD_NAMES[id]} onShow={() => change((l) => toggleHidden(l, id))} />;
    const body =
      id === 'ongoing' && ongoingEmpty ? (
        <OneLineCard title="Ongoing" text="Nothing open." action="New task" onPress={() => newTask()} />
      ) : (
        full(id)
      );
    if (!editing) return <View key={id}>{body}</View>;
    return (
      <EditFrame key={id} id={id} name={HOME_CARD_NAMES[id]} first={first} last={last} onHide={() => change((l) => toggleHidden(l, id))}>
        {body}
      </EditFrame>
    );
  };
  const { sides, foot } = homeColumns(homeLayout, { columns, editing });
  // One column of cards; on two columns the calendar and the collections stand alone.
  const cards = (ids: HomeCardId[]) => {
    const shown = ids.filter((id) => !homeLayout.hidden.includes(id));
    return (
      <ReorderGroup
        onMove={(id, by) =>
          change((l) => moveCard(l, id as HomeCardId, by, (other) => columns === 2 && !sameSide(id as HomeCardId, other)))
        }
      >
        {ids.map((id) => card(id, id === shown[0], id === shown[shown.length - 1]))}
      </ReorderGroup>
    );
  };

  return (
    <TabScreen
      title="Home"
      wall
      header={<HomeHeader now={now} name={name} inboxCount={inboxCount} wide={wide} onOpen={open} editing={editing} onEdit={setEditing} />}
    >
      <PageScroll contentContainerStyle={[styles.content, gap]} keyboardShouldPersistTaps="handled">
        <SignedOutCard onSignIn={() => open('/settings' as Href)} />
        {sides.length < 2 ? (
          sides[0] && cards(sides[0])
        ) : (
          <View style={[styles.columns, { gap: 24 }]}>
            <View style={[styles.left, gap]}>{cards(sides[0])}</View>
            <View style={[styles.right, gap]}>{cards(sides[1])}</View>
          </View>
        )}
        {cards(foot)}
      </PageScroll>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 0, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  left: { flex: 14, minWidth: 0 },
  right: { flex: 11, minWidth: 0 },
});
