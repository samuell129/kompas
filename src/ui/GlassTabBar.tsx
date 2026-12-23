// PC (web) tab bar. Wide windows: a floating glass strip (A3 Gallery, 22 Dec 2026: 92 px, 14 px from the window
// edges, icon over label, Settings at the bottom). Narrow windows: a glass bar at the bottom, the round "+" beside it.
import { Image } from 'expo-image';
import { router, type Href, type Tabs } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState, type ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMaybeNotes } from '../notes/NotesContext';
import { PHONE_ITEMS, SIDEBAR_ITEMS, tabHref } from './sidebarRules';
import { useTheme } from './appearance';
import { GlassCard } from './glass';
import { NewButton } from './NewButton';
import { NEW_GAP, usePhoneLift } from './phoneRoom';
import type { Made } from './phoneTop';
import { toggleSidebar } from './useGlobalShortcuts';
import { useGlide } from './useGlide';
import { useWebAppInsets } from './webAppInsets';
import { shrink } from './press';

export const SIDEBAR_MIN_WIDTH = 861;
/** The strip with its 14 px of air on both sides. */
export const SIDEBAR_WIDTH = 92 + 28;
/** Window width from which pages show three columns (Home, Money, Projects, the daily note). */
export const THREE_COLUMNS = 1060;

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** The phone bar's pages (owner, 2026-12-17); Inbox, Notes and Settings open from Home. */
export const PHONE_TABS: string[] = PHONE_ITEMS.map((x) => x.name);

const ICONS: Record<string, { ios: string; web: string }> = {
  index: { ios: 'house', web: 'home' },
  inbox: { ios: 'tray', web: 'inbox' },
  tasks: { ios: 'checkmark.circle', web: 'task_alt' },
  projects: { ios: 'folder', web: 'folder' },
  goals: { ios: 'target', web: 'target' },
  personal: { ios: 'person', web: 'person' },
  work: { ios: 'briefcase', web: 'work' },
  areas: { ios: 'square.grid.2x2', web: 'grid_view' },
  collections: { ios: 'square.stack.3d.up', web: 'layers' },
  calendar: { ios: 'calendar', web: 'calendar_month' },
  notes: { ios: 'doc.text', web: 'description' },
  settings: { ios: 'gearshape', web: 'settings' },
};

function Icon({ route, color, size }: { route: string; color: string; size: number }) {
  const i = ICONS[route];
  if (!i) return null;
  return <SymbolView name={{ ios: i.ios, android: i.web, web: i.web } as never} tintColor={color} size={size} />;
}

export function GlassTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  wide,
  madeOn,
}: TabBarProps & {
  wide: boolean;
  /** What a tab's page makes, by the tab's name. */
  madeOn?: (tab: string) => Made;
}) {
  const tabs = state.routes.map((route, index): SidebarItem => {
    const focused = state.index === index;
    const label = descriptors[route.key].options.title ?? route.name;
    const onPress = () => {
      const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!focused && !e.defaultPrevented) navigateToTab(route.key);
    };
    return { key: route.key, name: route.name, focused, label, onPress };
  });
  // A listed page that is not a tab (Tasks, Personal…) opens by its address.
  const items = (wide ? SIDEBAR_ITEMS : PHONE_ITEMS).map(
    ({ name, title }): SidebarItem =>
      tabs.find((x) => x.name === name) ?? {
        key: name,
        name,
        label: title,
        focused: false,
        onPress: () => router.navigate(tabHref(name) as Href),
      },
  );

  if (wide) return <Sidebar items={items} />;
  return <PhoneBar items={items} made={madeOn?.(state.routes[state.index].name)} />;
}

/** Narrow windows (the phone): a floating glass capsule like iOS 26's own tab bar; the current tab sits on a lighter rounded highlight.
 * The "+" sits beside it, on the narrowest phones above it. */
export function PhoneBar({ items, made }: { items: SidebarItem[]; made?: Made }) {
  const t = useTheme();
  const on = t.dark ? t.link : t.fill; // the fill was 2.5:1 on the dark bar
  const insets = useSafeAreaInsets();
  const extra = useWebAppInsets();
  const stacked = usePhoneLift() > 0;
  const page = items.find((x) => x.focused)?.name;
  const highlight = t.dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.06)';
  const { glide, gliding } = useGlide(
    items.findIndex((x) => x.focused),
    { borderRadius: t.radii.pill, backgroundColor: highlight },
    'phone-bar', // Personal and Work draw a bar of their own: the highlight goes on from the last one
  );
  return (
    <View
      testID="phone-tab-bar"
      pointerEvents="box-none"
      style={[styles.bottomWrap, stacked && styles.bottomStacked, { paddingBottom: Math.max(insets.bottom, extra.bottom, 10) }]}
    >
      <View role="navigation" aria-label="Pages" style={stacked ? styles.barWide : styles.barBeside}>
        <GlassCard floating style={[styles.capsule, { borderRadius: t.radii.pill }]}>
          {glide}
          {items.map(({ key, name, focused, label, onPress }) => (
            <Pressable
              key={key}
              accessibilityRole="link"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              onPress={onPress}
              style={({ pressed }) => [
                styles.bottomItem,
                { borderRadius: t.radii.pill },
                focused && !gliding && { backgroundColor: highlight },
                shrink(pressed),
              ]}
            >
              <Icon route={name} color={focused ? on : t.ink} size={24} />
              <Text numberOfLines={1} style={[styles.bottomLabel, { color: focused ? on : t.ink }]}>
                {label}
              </Text>
            </Pressable>
          ))}
        </GlassCard>
      </View>
      <NewButton area={page === 'work' || page === 'personal' ? page : undefined} made={made} />
    </View>
  );
}

export interface SidebarItem {
  key: string;
  name: string;
  label: string;
  focused: boolean;
  onPress: () => void;
}

/** How many things wait in the Inbox; 0 outside a NotesProvider. */
function useInboxCount(): number {
  const notes = useMaybeNotes();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!notes) return;
    let alive = true;
    const load = () => void notes.service.list('inbox').then((l) => alive && setN(l.length));
    load();
    const unsub = notes.store.subscribe(load);
    return () => {
      alive = false;
      unsub();
    };
  }, [notes]);
  return n;
}

/** The floating glass strip: on the tabs, and beside pushed screens on the PC (PcFrame). */
export function Sidebar({ items }: { items: SidebarItem[] }) {
  const t = useTheme();
  const on = t.dark ? t.link : t.fill; // as on the phone bar
  const inbox = useInboxCount();
  return (
    <View role="navigation" aria-label="Pages" testID="sidebar" style={styles.sideWrap}>
      <GlassCard floating style={styles.side}>
        <View style={styles.sideScroll}>
          <View style={styles.brand}>
            <Image source={require('../../assets/images/icon.png')} style={styles.logo} contentFit="contain" accessibilityLabel="" />
          </View>
          {items.map(({ key, name, focused, label, onPress }) => (
            <Pressable
              key={key}
              accessibilityRole="link"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={name === 'inbox' && inbox ? `${label}, ${inbox} to go through` : label}
              onPress={onPress}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.sideItem,
                name === 'settings' && styles.sideLast,
                focused
                  ? { backgroundColor: t.dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.06)' }
                  : hovered && { backgroundColor: t.glass2 },
                shrink(pressed),
              ]}
            >
              <View>
                <Icon route={name} color={focused ? on : t.ink} size={22} />
                {name === 'inbox' && inbox > 0 && (
                  <View style={styles.sideCount}>
                    <Text style={styles.sideCountText}>{inbox > 99 ? '99+' : String(inbox)}</Text>
                  </View>
                )}
              </View>
              <Text numberOfLines={1} style={[styles.sideLabel, { color: focused ? on : t.ink }]}>
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
      </GlassCard>
    </View>
  );
}

/** PC, sidebar hidden (Ctrl/⌘+\\): a small button that brings it back. */
export function ShowSidebar() {
  const t = useTheme();
  return (
    <View style={{ width: 56, paddingTop: 16, alignItems: 'center' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Show sidebar"
        onPress={toggleSidebar}
        style={({ hovered }: { hovered?: boolean }) => ({
          width: 40,
          height: 40,
          borderRadius: 20,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: hovered ? t.fill + '33' : t.control,
        })}
      >
        <SymbolView name={{ ios: 'sidebar.left', android: 'menu', web: 'menu' } as never} tintColor={t.onWall} size={20} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  sideWrap: { width: SIDEBAR_WIDTH, padding: 14, paddingRight: 14, height: '100%' },
  // A low window: the items move closer (64 to 46 px), and below that the strip scrolls.
  side: { flex: 1, padding: 0, borderRadius: 28 },
  sideScroll: { flex: 1, gap: 2, padding: 8, overflow: 'auto' as 'scroll', ...({ scrollbarWidth: 'none' } as object) },
  brand: { alignItems: 'center', paddingTop: 8, paddingBottom: 8 },
  logo: { width: 28, height: 28, borderRadius: 7 },
  sideItem: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    flexShrink: 1,
    flexBasis: 64,
    minHeight: 46,
    borderRadius: 20,
  },
  sideLast: { marginTop: 'auto' },
  sideLabel: { fontSize: 13, lineHeight: 16, fontWeight: '600', letterSpacing: -0.1 },
  sideCount: {
    position: 'absolute',
    top: -4,
    left: 12,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: '#E30000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideCountText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  // Floats in front of the page: the page runs on behind the capsule and shows around its rounded ends
  // (owner, 2026-12-15). Pages leave PHONE_BAR_ROOM at their foot so the last row can scroll clear of it.
  bottomWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: NEW_GAP,
    paddingHorizontal: 8,
    paddingTop: 6,
    backgroundColor: 'transparent',
  },
  bottomStacked: { flexDirection: 'column-reverse' },
  barBeside: { flex: 1, minWidth: 0 },
  barWide: { width: '100%' },
  capsule: {
    flexDirection: 'row',
    padding: 3,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
  },
  bottomItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 54, paddingHorizontal: 2 },
  bottomLabel: { fontSize: 10, fontWeight: '600', letterSpacing: -0.1 }, // iOS tab bar size: room for "Collections"
});
