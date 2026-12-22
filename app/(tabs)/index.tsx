// Home (spec 8.2): the greeting and clock, then the cards — Calendar, Habits, Ongoing, Areas and
// Collections — in the order and with the ones hidden that Edit Home saved (Phase 5, option A,
// docs/mockups/dashboards.png; src/home/homeLayout). PC: three columns of equal height once the content
// is at least THREE_COLUMNS wide (cards past the third stack in the last column), rows of two below that
// (the calendar's weekday names ran together at 900 px), so no card leaves a gap; phone: one column.
// A card with nothing in it is one line with the action that fills it.
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SymbolView } from 'expo-symbols';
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
import { HOME_CARD_NAMES, homeBlocks, moveCard, toggleHidden, type HomeCardId, type HomeLayout } from '@/src/home/homeLayout';
import { useNewTask } from '@/src/tasks/NewTask';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '@/src/ui/PageScroll';
import { shrink } from '@/src/ui/press';

/** Window width from which the top row has three columns, as on the daily note. */
const THREE_COLUMNS = 1100;

/** While editing: a card in a dashed frame with Move earlier, Move later and Hide above it. */
function EditFrame({
  id,
  fill,
  vertical,
  onChange,
  children,
}: {
  id: HomeCardId;
  fill: boolean;
  /** One column: earlier is up, later is down. */
  vertical: boolean;
  onChange: (change: (l: HomeLayout) => HomeLayout) => void;
  children: ReactNode;
}) {
  const t = useTheme();
  const name = HOME_CARD_NAMES[id];
  const icon = (ios: string, web: string, label: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.editIcon, { backgroundColor: t.glass2, borderColor: t.edge }, shrink(pressed)]}
    >
      <SymbolView name={{ ios, android: web, web } as never} tintColor={t.link} size={16} />
    </Pressable>
  );
  return (
    <View style={[styles.frame, { borderColor: t.fill, gap: t.space.sm }, fill && { flex: 1 }]}>
      <View style={[styles.editBar, { gap: t.space.sm }]}>
        {icon(vertical ? 'arrow.up' : 'arrow.left', vertical ? 'arrow_upward' : 'arrow_back', `Move ${name} earlier`, () =>
          onChange((l) => moveCard(l, id, -1)),
        )}
        {icon(vertical ? 'arrow.down' : 'arrow.right', vertical ? 'arrow_downward' : 'arrow_forward', `Move ${name} later`, () =>
          onChange((l) => moveCard(l, id, 1)),
        )}
        <View style={{ flex: 1 }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Hide ${name}`}
          hitSlop={6}
          onPress={() => onChange((l) => toggleHidden(l, id))}
        >
          <Text style={[t.type.body, { color: t.link, fontWeight: '600' }]}>Hide</Text>
        </Pressable>
      </View>
      {children}
    </View>
  );
}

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
      <EditFrame key={id} id={id} fill={fill} vertical={columns === 1} onChange={change}>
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
              return (
                <View key={b.id} style={[styles.frame, styles.hiddenRow, { borderColor: t.edge, gap: t.space.sm }]}>
                  <Text style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>{HOME_CARD_NAMES[b.id]}</Text>
                  <Text style={[t.type.body, { color: t.mute, flex: 1 }]}>hidden</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Show ${HOME_CARD_NAMES[b.id]}`}
                    hitSlop={6}
                    onPress={() => change((l) => toggleHidden(l, b.id))}
                  >
                    <Text style={[t.type.body, { color: t.link, fontWeight: '600' }]}>Show</Text>
                  </Pressable>
                </View>
              );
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
  frame: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 26, padding: 6 },
  editBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingTop: 2 },
  editIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hiddenRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
});
