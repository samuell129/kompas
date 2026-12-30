// Home's top (Apple redesign, 24 Dec 2026): the day as the title, the week under it, and one capsule of round buttons.
// Phone: Inbox with its count and a menu (Daily note, Notes, Settings, Edit Home), then a search field. PC: Search and
// Daily note; the rest is in the strip, Edit Home in the ⋮ menu. While editing the capsule gives way to Done.
// With a name in Settings the greeting stands before the week. It follows the clock, so the day changes at midnight.
import type { Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { dayKey, greeting, isoWeek } from '../days/dates';
import { SyncIcon } from './SyncIcon';
import { useTheme } from '../ui/appearance';
import { Button } from '../ui/controls';
import { usePageActions } from '../ui/pageActions';
import { PAGE_INNER } from '../ui/pageWidth';
import { PhoneMenu, QuietButtons, RoundButton, symbol } from '../ui/phoneTop';
import { Pressable } from '../ui/Pressable';
import { shrink } from '../ui/press';
import { emitShortcut } from '../ui/shortcuts';

export function HomeHeader({
  now,
  name,
  inboxCount,
  wide,
  onOpen,
  editing = false,
  onEdit = () => undefined,
}: {
  now: Date;
  name: string;
  inboxCount: number;
  wide: boolean;
  onOpen: (href: Href) => void;
  /** Phase 5: Edit Home is on; its button reads Done. */
  editing?: boolean;
  onEdit?: (on: boolean) => void;
}) {
  const t = useTheme();
  const [menu, setMenu] = useState(false);
  const day = (o: Intl.DateTimeFormatOptions) => now.toLocaleDateString('en-GB', o);
  const weekday = day({ weekday: 'long' });
  const date = day({ day: 'numeric', month: 'long' });
  const hello = name.trim() ? `${greeting(now)}, ${name.trim()}. ` : '';
  const go = (href: string) => () => onOpen(href as Href);
  const daily = go(`/day/${dayKey(now)}`);
  const edit = () => onEdit(true);
  usePageActions('Home', wide && !editing ? [{ label: 'Edit Home', icon: ['dashboard_customize', 'square.grid.2x2'], onPress: edit }] : []);

  return (
    <View testID="home-header" style={[styles.column, menu && styles.over]}>
      <View style={[styles.top, wide ? styles.topWide : styles.topPhone, menu && styles.over]}>
        <View style={styles.words}>
          <Text accessibilityRole="header" style={[t.type.largeTitle, { color: t.onWall }]}>
            {wide ? `${weekday}, ${date}` : weekday}
          </Text>
          <Text style={[styles.sub, { color: t.onWall2 }]}>
            {hello}
            {wide ? `Week ${isoWeek(now)}` : `${date}, week ${isoWeek(now)}`}
          </Text>
        </View>
        {editing ? (
          <Button label="Done" onPress={() => onEdit(false)} />
        ) : (
          <QuietButtons.Provider value="capsule">
            <View style={[styles.capsule, { backgroundColor: t.control, borderColor: t.edge }]}>
              {wide ? (
                <>
                  <RoundButton label="Search" icon={['search', 'magnifyingglass']} onPress={() => emitShortcut('search')} />
                  <RoundButton label="Daily note" icon={['today', 'calendar']} onPress={daily} />
                </>
              ) : (
                <>
                  <SyncIcon onOpen={go('/settings?pane=account')} />
                  <View>
                    <RoundButton label={inboxCount ? `Inbox, ${inboxCount}` : 'Inbox'} icon={['inbox', 'tray']} onPress={go('/inbox')} />
                    {inboxCount > 0 && (
                      <View testID="inbox-badge" pointerEvents="none" aria-hidden style={styles.badge}>
                        <Text style={styles.badgeText}>{inboxCount > 99 ? '99+' : String(inboxCount)}</Text>
                      </View>
                    )}
                  </View>
                  <PhoneMenu
                    page="Home"
                    onOpen={setMenu}
                    items={[
                      { label: 'Daily note', icon: ['today', 'calendar'], onPress: daily },
                      { label: 'Notes', icon: ['description', 'doc.text'], onPress: go('/notes') },
                      { label: 'Settings', icon: ['settings', 'gearshape'], onPress: go('/settings') },
                      { label: 'Edit Home', icon: ['dashboard_customize', 'square.grid.2x2'], onPress: edit },
                    ]}
                  />
                </>
              )}
            </View>
          </QuietButtons.Provider>
        )}
      </View>
      {!wide && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Search"
          onPress={() => emitShortcut('search')}
          style={({ pressed }) => [styles.search, { backgroundColor: t.solidCard, borderColor: t.edge }, shrink(pressed)]}
        >
          <SymbolView name={symbol(['search', 'magnifyingglass'])} tintColor={t.mute} size={20} />
          <Text style={[styles.searchText, { color: t.mute }]}>Search</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // As wide as the cards under it, so the title and the capsule stand over their edges (owner, 15 Dec).
  column: { gap: 14, width: '100%', maxWidth: PAGE_INNER, alignSelf: 'center' },
  over: { zIndex: 60 },
  top: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  topWide: { alignItems: 'center' },
  // The capsule stands on a row of its own above the title, as on every phone page.
  topPhone: { flexDirection: 'column-reverse', gap: 2 },
  words: { flexShrink: 1, minWidth: 0 },
  sub: { fontSize: 15, fontWeight: '600' },
  capsule: { flexDirection: 'row', alignSelf: 'flex-end', borderRadius: 22, borderWidth: StyleSheet.hairlineWidth },
  badge: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 999,
    paddingHorizontal: 4,
    backgroundColor: '#E30000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchText: { fontSize: 16 },
});
