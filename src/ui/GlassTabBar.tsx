// PC (web) tab bar. Wide windows: a floating glass sidebar (232 px, 14 px from the window edges, radius 22,
// the current page a blue pill). Narrow windows: a glass bar at the bottom.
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
import { toggleSidebar } from './useGlobalShortcuts';
import { useWebAppInsets } from './webAppInsets';
import { shrink } from './press';

export const SIDEBAR_MIN_WIDTH = 861;

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Room a page leaves at its foot on the phone so its last row scrolls clear of the floating bar. */
export const PHONE_BAR_ROOM = 120;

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

export function GlassTabBar({ state, descriptors, emitter, navigateToTab, wide }: TabBarProps & { wide: boolean }) {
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
  return <PhoneBar items={items} />;
}

/** Narrow windows (the phone): a floating glass capsule like iOS 26's own tab bar; the current tab sits on a lighter rounded highlight. */
export function PhoneBar({ items }: { items: SidebarItem[] }) {
  const t = useTheme();
  const on = t.dark ? t.link : t.fill; // the fill was 2.5:1 on the dark bar
  const insets = useSafeAreaInsets();
  const extra = useWebAppInsets();
  return (
    <View
      testID="phone-tab-bar"
      role="navigation"
      aria-label="Pages"
      pointerEvents="box-none"
      style={[styles.bottomWrap, { paddingBottom: Math.max(insets.bottom, extra.bottom, 10) }]}
    >
      <GlassCard floating style={[styles.capsule, { borderRadius: t.radii.pill }]}>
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
              focused && { backgroundColor: t.dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.06)' },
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
  );
}

export interface SidebarItem {
  key: string;
  name: string;
  label: string;
  focused: boolean;
  onPress: () => void;
}

/** The floating glass sidebar: on the tabs, and beside pushed screens on the PC (PcFrame). */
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

export function Sidebar({ items }: { items: SidebarItem[] }) {
  const t = useTheme();
  const inbox = useInboxCount();
  return (
    <View role="navigation" aria-label="Pages" style={styles.sideWrap}>
      <GlassCard floating style={styles.side}>
        <View style={styles.brand}>
          <Image source={require('../../assets/images/icon.png')} style={styles.logo} contentFit="contain" accessibilityLabel="" />
          <Text style={[styles.brandText, { color: t.ink }]}>Kompas</Text>
        </View>
        {items.map(({ key, name, focused, label, onPress }) => (
          <Pressable
            key={key}
            accessibilityRole="link"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={name === 'inbox' && inbox ? `${label}, ${inbox} to go through` : label}
            onPress={onPress}
            style={({ hovered }: { hovered?: boolean }) => [
              styles.sideItem,
              { borderRadius: t.radii.pill },
              focused ? { backgroundColor: t.fill } : hovered && { backgroundColor: t.glass2 },
            ]}
          >
            <Icon route={name} color={focused ? t.onFill : t.ink} size={20} />
            <Text style={[styles.sideLabel, { color: focused ? t.onFill : t.ink }]}>{label}</Text>
            {name === 'inbox' && inbox > 0 && (
              <Text style={[styles.sideCount, { color: focused ? t.onFill : t.mute }]}>{String(inbox)}</Text>
            )}
          </Pressable>
        ))}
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
          backgroundColor: hovered ? t.fill + '33' : t.solid ? t.solidCard : t.glass2,
        })}
      >
        <SymbolView name={{ ios: 'sidebar.left', android: 'menu', web: 'menu' } as never} tintColor={t.onWall} size={20} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  sideWrap: { width: 232 + 28, padding: 14, height: '100%' },
  side: { flex: 1, gap: 4, padding: 12 },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: 14,
  },
  logo: { width: 28, height: 28, borderRadius: 7 },
  brandText: { fontSize: 20, fontWeight: '700', letterSpacing: -0.4 },
  sideItem: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40, paddingHorizontal: 14 },
  sideLabel: { fontSize: 15, fontWeight: '600', flex: 1 },
  sideCount: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  // Floats in front of the page: the page runs on behind the capsule and shows around its rounded ends
  // (owner, 2026-12-15). Pages leave PHONE_BAR_ROOM at their foot so the last row can scroll clear of it.
  bottomWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 8, paddingTop: 6, backgroundColor: 'transparent' },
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
