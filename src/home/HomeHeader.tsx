// Home's header: round buttons (Search, Inbox with its count, Today, Notes; Settings on the phone, where the
// sidebar is not there to hold it; Edit Home, which reads Done while editing), each named in a tooltip on hover, the date
// with the week number, the greeting, and on wide windows a large clock. It follows the clock, so
// the date and greeting change at midnight without a reload.
import type { Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { dayKey, greeting, isoWeek } from '../days/dates';
import { emitShortcut } from '../ui/shortcuts';
import { Button } from '../ui/controls';
import { useTheme } from '../ui/appearance';
import { PAGE_INNER } from '../ui/pageWidth';

const p2 = (n: number) => String(n).padStart(2, '0');

/** Home's content column (padding included); the header lines up with the cards inside it. */

function RoundButton({
  label,
  ios,
  web,
  badge,
  onPress,
}: {
  label: string;
  ios: string;
  web: string;
  badge?: number;
  onPress: () => void;
}) {
  const t = useTheme();
  const name = badge ? `${label}, ${badge}` : label;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.round,
        { backgroundColor: t.solid ? t.solidCard : t.glass2, borderColor: t.edge },
        hovered && { backgroundColor: t.fill + '33' },
        pressed && { opacity: 0.6 },
      ]}
    >
      {({ hovered }: { hovered?: boolean }) => (
        <>
          <SymbolView name={{ ios, android: web, web } as never} tintColor={t.ink} size={20} />
          {badge ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{badge > 99 ? '99+' : String(badge)}</Text>
            </View>
          ) : null}
          {/* The pointer's tooltip (Apple: make each toolbar control's meaning clear). */}
          {hovered && (
            <View pointerEvents="none" style={[styles.tip, { backgroundColor: t.solidCard, borderColor: t.edge }]}>
              <Text numberOfLines={1} style={[t.type.small, { color: t.ink }]}>
                {name}
              </Text>
            </View>
          )}
        </>
      )}
    </Pressable>
  );
}

export function HomeHeader({
  now,
  name,
  inboxCount,
  wide,
  onOpen,
  editing = false,
  onEdit,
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
  const date = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
  const title = name.trim() ? `${greeting(now)}, ${name.trim()}.` : `${greeting(now)}.`;

  const buttons = (
    <View style={[styles.buttons, { gap: t.space.sm }]}>
      {/* Phase 3 (2A): search first; on the PC Ctrl/⌘+K opens the same box. */}
      <RoundButton label="Search" ios="magnifyingglass" web="search" onPress={() => emitShortcut('search')} />
      <RoundButton label="Inbox" ios="tray" web="inbox" badge={inboxCount} onPress={() => onOpen('/inbox' as Href)} />
      <RoundButton label="Today" ios="sun.max" web="today" onPress={() => onOpen(`/day/${dayKey(now)}` as Href)} />
      <RoundButton label="Notes" ios="doc.text" web="description" onPress={() => onOpen('/notes' as Href)} />
      {/* PC: Settings lives in the sidebar (and Ctrl/⌘+,), not in this toolbar (Apple, Settings). Light and
          dark follow the system, or Settings › Appearance; there is no switch here (Apple, Dark Mode). */}
      {!wide && <RoundButton label="Settings" ios="slider.horizontal.3" web="tune" onPress={() => onOpen('/settings' as Href)} />}
      {/* Phase 5 (A): choose and order Home's cards here, on the page. */}
      {onEdit &&
        (editing ? (
          <Button label="Done" onPress={() => onEdit(false)} />
        ) : (
          <RoundButton label="Edit Home" ios="square.grid.2x2" web="dashboard_customize" onPress={() => onEdit(true)} />
        ))}
    </View>
  );

  return (
    // The greeting sits over the cards' left edge and the clock over their right edge (owner, 2026-12-15).
    <View testID="home-header" style={styles.column}>
      {!wide && buttons}
      <View style={styles.titleRow}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={[styles.kicker, { color: t.onWall2 }]}>
            {`${date}, `}
            <Text style={{ color: t.link }}>{`Week ${isoWeek(now)}`}</Text>
          </Text>
          <Text accessibilityRole="header" style={[t.type.largeTitle, { color: t.onWall }]}>
            {title}
          </Text>
        </View>
        {wide && (
          <View style={{ alignItems: 'flex-end', gap: 6 }}>
            {buttons}
            <Text accessibilityLabel={`It is ${p2(now.getHours())}:${p2(now.getMinutes())}`} style={[styles.clock, { color: t.onWall }]}>
              {`${p2(now.getHours())}:${p2(now.getMinutes())}`}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { gap: 2, width: '100%', maxWidth: PAGE_INNER, alignSelf: 'center' },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end' },
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: '#E30000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  tip: {
    position: 'absolute',
    top: 46,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    zIndex: 10,
  },
  titleRow: { flexDirection: 'row', alignItems: 'flex-end' },
  kicker: { fontSize: 15, fontWeight: '600' },
  clock: { fontSize: 56, fontWeight: '200', letterSpacing: -1.5, fontVariant: ['tabular-nums'] },
});
