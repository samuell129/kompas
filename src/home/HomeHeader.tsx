// Home's header: round buttons (Inbox with its count, Today, Notes, Settings, light/dark), the date
// with the week number, the greeting, and on wide windows a large clock. It follows the clock, so
// the date and greeting change at midnight without a reload.
import type { Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { dayKey, greeting, isoWeek } from '../days/dates';
import { useAppearance, useTheme } from '../ui/appearance';

const p2 = (n: number) => String(n).padStart(2, '0');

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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge}` : label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.round,
        { backgroundColor: t.solid ? t.solidCard : t.glass2, borderColor: t.edge },
        pressed && { opacity: 0.6 },
      ]}>
      <SymbolView name={{ ios, android: web, web } as never} tintColor={t.ink} size={20} />
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge > 99 ? '99+' : String(badge)}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function HomeHeader({
  now,
  name,
  inboxCount,
  wide,
  onOpen,
}: {
  now: Date;
  name: string;
  inboxCount: number;
  wide: boolean;
  onOpen: (href: Href) => void;
}) {
  const t = useTheme();
  const { setMode } = useAppearance();
  const date = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
  const title = name.trim() ? `${greeting(now)}, ${name.trim()}.` : `${greeting(now)}.`;

  const buttons = (
    <View style={[styles.buttons, { gap: t.space.sm }]}>
      <RoundButton label="Inbox" ios="tray" web="inbox" badge={inboxCount} onPress={() => onOpen('/inbox' as Href)} />
      <RoundButton label="Today" ios="sun.max" web="today" onPress={() => onOpen(`/day/${dayKey(now)}` as Href)} />
      <RoundButton label="Notes" ios="doc.text" web="description" onPress={() => onOpen('/notes' as Href)} />
      <RoundButton label="Settings" ios="slider.horizontal.3" web="tune" onPress={() => onOpen('/settings' as Href)} />
      <RoundButton
        label={t.dark ? 'Light mode' : 'Dark mode'}
        ios={t.dark ? 'sun.max' : 'moon'}
        web={t.dark ? 'light_mode' : 'dark_mode'}
        onPress={() => setMode(t.dark ? 'light' : 'dark')}
      />
    </View>
  );

  return (
    <View style={{ gap: 2 }}>
      {!wide && buttons}
      <View style={styles.titleRow}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={[styles.kicker, { color: t.onWall2 }]}>
            {`${date} · `}
            <Text style={{ color: t.link }}>{`Week ${isoWeek(now)}`}</Text>
          </Text>
          <Text accessibilityRole="header" style={[t.type.largeTitle, { color: t.onWall }]}>
            {title}
          </Text>
        </View>
        {wide && (
          <View style={{ alignItems: 'flex-end', gap: 6 }}>
            {buttons}
            <Text
              accessibilityLabel={`It is ${p2(now.getHours())}:${p2(now.getMinutes())}`}
              style={[styles.clock, { color: t.onWall }]}>
              {`${p2(now.getHours())}:${p2(now.getMinutes())}`}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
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
  titleRow: { flexDirection: 'row', alignItems: 'flex-end' },
  kicker: { fontSize: 15, fontWeight: '600' },
  clock: { fontSize: 56, fontWeight: '200', letterSpacing: -1.5, fontVariant: ['tabular-nums'] },
});
