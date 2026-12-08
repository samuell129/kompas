// Home: the greeting, today's date and week, and the capture box. Stage 0 has nothing else.
// On narrow windows (the phone) Inbox, Notes and Settings are reached from round buttons here,
// because the bottom bar holds only Home, Ongoing, Areas, Collections and Calendar.
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useRouter, type Href } from 'expo-router';
import { useNotes } from '@/src/notes/useNotes';
import { useSharedSettings } from '@/src/settings/useSharedSettings';
import { greeting, isoWeek } from '@/src/days/dates';
import { useTheme } from '@/src/ui/useTheme';
import { TabScreen } from '@/src/ui/TabScreen';
import { CaptureBox } from '@/src/ui/CaptureBox';
import { SIDEBAR_MIN_WIDTH } from '@/src/ui/GlassTabBar';

const SHORTCUTS = [
  // Href casts: the typed-routes file only learns of new routes when the dev server next runs.
  { href: '/inbox' as Href, label: 'Inbox', ios: 'tray', web: 'inbox' },
  { href: '/notes' as Href, label: 'Notes', ios: 'doc.text', web: 'description' },
  { href: '/settings' as Href, label: 'Settings', ios: 'gearshape', web: 'settings' },
] as const;

export default function HomeScreen() {
  const t = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { name } = useSharedSettings();
  const inboxCount = useNotes('inbox').length;
  const now = new Date();
  const date = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
  const kicker = `${date} · Week ${isoWeek(now)}`;
  const title = name.trim() ? `${greeting(now)}, ${name.trim()}.` : `${greeting(now)}.`;

  return (
    <TabScreen title={title} kicker={kicker}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <CaptureBox autoFocus />
        {width < SIDEBAR_MIN_WIDTH ? (
          <View style={styles.row}>
            {SHORTCUTS.map((s) => {
              const label = s.label === 'Inbox' && inboxCount > 0 ? `Inbox ${inboxCount}` : s.label;
              return (
                <Pressable
                  key={s.label}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  onPress={() => router.push(s.href)}
                  style={({ pressed }) => [styles.shortcut, pressed && { opacity: 0.6 }]}>
                  <View style={[styles.round, { backgroundColor: t.glass2, borderColor: t.line }]}>
                    <SymbolView name={{ ios: s.ios, android: s.web, web: s.web } as never} tintColor={t.ink} size={22} />
                  </View>
                  <Text style={[styles.label, { color: t.onWall }]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </ScrollView>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 24, gap: 18 },
  row: { flexDirection: 'row', justifyContent: 'center', gap: 28 },
  shortcut: { alignItems: 'center', gap: 6, minWidth: 64 },
  round: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  label: { fontSize: 13, fontWeight: '600' },
});
