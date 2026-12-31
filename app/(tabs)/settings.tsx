import { CalendarSettings } from '@/src/settings/CalendarSettings';
import { RemindersSettings } from '@/src/reminders/RemindersSettings';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { getAuth } from '@/src/auth';
import { useSyncStatus } from '@/src/sync/syncStatus';
import { rememberAccountId } from '@/src/sync/syncEngine';
import { useNotesStore } from '@/src/notes/NotesContext';
import { useTheme } from '@/src/ui/useTheme';
import { AppearanceSettings } from '@/src/ui/AppearanceSettings';
import { TabScreen } from '@/src/ui/TabScreen';
import { GlassCard, Surface } from '@/src/ui/glass';
import { confirmAction } from '@/src/ui/confirm';
import { Button } from '@/src/ui/controls';
import { NameCard } from '@/src/settings/NameCard';
import { TagsEditor } from '@/src/settings/TagsEditor';
import { TemplatesEditor } from '@/src/settings/TemplatesEditor';
import { useTemplates } from '@/src/notes/useTemplates';
import { useNoteIndex } from '@/src/notes/noteIndex';
import { tagCounts } from '@/src/notes/noteTags';
import { HabitsEditor } from '@/src/settings/HabitsEditor';
import { BibleEditor, JournalQuestionsEditor, FitnessEditor, VitaminsEditor } from '@/src/settings/ListEditor';
import { translationName } from '@/src/settings/bibleTranslations';
import Constants from 'expo-constants';
import { SHORTCUT_LIST } from '@/src/ui/shortcuts';
import { SettingsPanes, type Pane } from '@/src/settings/SettingsPanes';
import { useSharedSettings } from '@/src/settings/useSharedSettings';
import { useAppearance } from '@/src/ui/appearance';
import { SECTION_HEADING } from '@/src/ui/heading';

const MODE_TEXT = { auto: 'Auto', light: 'Light', dark: 'Dark' } as const;
const STATUS_COLOR: Record<string, string> = { ok: '#34C759', syncing: '#0A84FF', offline: '#FF9500', error: '#FF3B30' };
const version = Constants.expoConfig?.version ?? '';

const STATUS_TEXT: Record<string, string> = {
  idle: 'Not synced yet',
  syncing: 'Syncing…',
  ok: 'Up to date',
  offline: 'Offline — will retry',
  'signed-out': 'Signed out',
  error: 'Sync error — will retry',
};

export default function SettingsScreen() {
  const t = useTheme();
  const router = useRouter();
  const { pane } = useLocalSearchParams<{ pane?: string }>();
  const { status, lastSync, conflicts, message, syncNow } = useSyncStatus();
  const store = useNotesStore();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [code, setCode] = useState<{ userCode: string; uri: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const shared = useSharedSettings();
  const noteIndex = useNoteIndex();
  const appearance = useAppearance();

  const check = useCallback(() => {
    getAuth()
      .isSignedIn()
      .then(setSignedIn, () => setSignedIn(false));
  }, []);
  useEffect(check, [check]);
  // A sync that reports 'signed-out' means the stored sign-in is gone. Adjusted during render
  // when the status changes (React's pattern for state derived from a changing value).
  const [seenStatus, setSeenStatus] = useState(status);
  if (status !== seenStatus) {
    setSeenStatus(status);
    if (status === 'signed-out') setSignedIn(false);
  }

  const signIn = async () => {
    setError(null);
    setCopied(false);
    setBusy(true);
    try {
      await getAuth().signIn((userCode, uri) => setCode({ userCode, uri }));
      setCode(null);
      // The first account signed in on this device owns its notes (sync refuses another one).
      await rememberAccountId(
        store,
        await getAuth()
          .getAccountId()
          .catch(() => null),
      ).catch(() => undefined);
      setSignedIn(true);
      syncNow().catch(() => undefined);
    } catch (e) {
      setCode(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const signOut = () =>
    confirmAction(
      'Sign out?',
      'Syncing stops. Your notes stay on this device, and anyone who opens Kompas here can read them (private folders stay locked). ' +
        'On a device that isn’t yours, also clear this site’s data in the browser.',
      'Sign out',
      () => {
        void getAuth()
          .signOut()
          .then(() => {
            setSignedIn(false);
            return syncNow(); // status shows 'signed-out' right away
          })
          .catch(() => undefined);
      },
    );

  const copy = async () => {
    if (!code) return;
    await Clipboard.setStringAsync(code.userCode);
    setCopied(true);
  };

  const btn = (label: string, onPress: () => void, opts: { disabled?: boolean; danger?: boolean; secondary?: boolean } = {}) => (
    <Button
      label={label}
      onPress={onPress}
      disabled={opts.disabled}
      variant={opts.danger ? 'danger' : opts.secondary ? 'secondary' : 'primary'}
    />
  );

  const account = (
    <GlassCard style={styles.card}>
      <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
        Account
      </Text>
      {signedIn === null && <ActivityIndicator />}
      {signedIn === false && !code && (
        <>
          <Text style={{ color: t.mute }}>Sign in with Microsoft to sync notes through OneDrive.</Text>
          {error && <Text style={{ color: t.danger }}>{error}</Text>}
          {btn(error ? 'Try again' : 'Sign in', signIn, { disabled: busy })}
        </>
      )}
      {/* A device code: the phone app and the PC app (the web sign-in goes to Microsoft instead). */}
      {code && (
        <Surface style={styles.inner}>
          <Text style={{ color: t.mute }}>Enter this code on the Microsoft page:</Text>
          <Text selectable style={[styles.code, { color: t.ink }]}>
            {code.userCode}
          </Text>
          {btn(copied ? 'Copied' : 'Copy code', copy)}
          {btn('Open the Microsoft page', () => Linking.openURL(code.uri || 'https://microsoft.com/devicelogin'), {
            secondary: true,
          })}
          <Text style={{ color: t.mute }}>Waiting for you to finish signing in…</Text>
        </Surface>
      )}
      {signedIn === true && <Text style={{ color: t.mute }}>Signed in with Microsoft. Notes sync through OneDrive.</Text>}
      {signedIn === true && btn('Sign out', signOut, { danger: true })}
    </GlassCard>
  );

  const sync = (
    <GlassCard style={styles.card}>
      <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
        Sync
      </Text>
      <View style={styles.statusRow}>
        <View style={[styles.dot, { backgroundColor: STATUS_COLOR[status] ?? t.mute }]} />
        <Text style={{ color: t.ink, fontSize: 16, fontWeight: '600' }}>{STATUS_TEXT[status] ?? status}</Text>
      </View>
      {status === 'error' && message && <Text style={{ color: t.danger }}>{message}</Text>}
      <Text style={{ color: t.mute }}>{`Last sync: ${lastSync ? new Date(lastSync).toLocaleString() : 'never'}`}</Text>
      {btn('Sync now', () => syncNow().catch(() => undefined), {
        disabled: status === 'syncing' || signedIn === false,
        secondary: true,
      })}
      {conflicts > 0 && (
        <Pressable accessibilityRole="button" onPress={() => router.push('/conflicts')}>
          <Text style={{ color: t.danger, fontSize: 16, fontWeight: '600' }}>
            {`${conflicts} ${conflicts === 1 ? 'conflict' : 'conflicts'} — tap to resolve`}
          </Text>
        </Pressable>
      )}
    </GlassCard>
  );

  const templateCount = useTemplates().list.length;
  const tagCount = tagCounts(noteIndex.map((n) => n.tags)).length;
  const shownCalendars = shared.calendars.filter((c) => c.show).length + shared.icalCalendars.filter((c) => c.show).length;
  const panes: Pane[] = [
    {
      id: 'general',
      label: 'General',
      icon: 'general',
      color: '#8E8E93',
      sub: `${shared.name || 'No name'}, ${MODE_TEXT[appearance.mode]}`,
      group: true,
      render: () => (
        <>
          <NameCard />
          <GlassCard style={styles.card}>
            <AppearanceSettings />
          </GlassCard>
        </>
      ),
    },
    {
      id: 'habits',
      label: 'Habits',
      icon: 'habits',
      color: '#248A3D',
      sub: `${shared.habits.filter((h) => !h.retired).length} active`,
      group: true,
      render: () => <HabitsEditor />,
    },
    {
      id: 'journal',
      label: 'Journal questions',
      icon: 'journal',
      color: '#C93400',
      sub: `${shared.journalQuestions.length} questions`,
      render: () => <JournalQuestionsEditor />,
    },
    {
      id: 'vitamins',
      label: 'Vitamins',
      icon: 'vitamins',
      color: '#0C817B',
      sub: `${shared.vitamins.length} listed`,
      render: () => <VitaminsEditor />,
    },
    {
      id: 'fitness',
      label: 'Fitness',
      icon: 'fitness',
      color: '#FF2D55',
      sub: shared.workoutWeeklyGoal > 0 ? `${shared.workoutWeeklyGoal} workouts a week` : 'No weekly goal',
      render: () => <FitnessEditor />,
    },
    {
      id: 'bible',
      label: 'Bible',
      icon: 'bible',
      color: '#B8860B',
      sub: `Verse of the day: ${translationName(shared.verseTranslation)}`,
      render: () => <BibleEditor />,
    },
    {
      id: 'tags',
      label: 'Tags',
      icon: 'tags',
      color: '#636366',
      sub: tagCount === 1 ? '1 tag' : `${tagCount} tags`,
      group: true,
      render: () => <TagsEditor />,
    },
    {
      id: 'templates',
      label: 'Templates',
      icon: 'templates',
      color: '#5856D6',
      sub: templateCount === 1 ? '1 template' : `${templateCount} templates`,
      render: () => <TemplatesEditor />,
    },
    {
      id: 'calendar',
      label: 'Calendar',
      icon: 'calendar',
      color: '#FF3B30',
      sub: `${shownCalendars} ${shownCalendars === 1 ? 'calendar' : 'calendars'} shown`,
      group: true,
      render: () => <CalendarSettings />,
    },
    ...(Platform.OS === 'web'
      ? [
          {
            id: 'reminders',
            label: 'Reminders',
            icon: 'reminders' as const,
            color: '#AF52DE',
            sub: 'On each device',
            render: () => <RemindersSettings />,
          },
        ]
      : []),
    {
      id: 'account',
      label: 'Account & sync',
      icon: 'account',
      color: '#0A84FF',
      sub: signedIn === false ? 'Signed out' : (STATUS_TEXT[status] ?? status),
      render: () => (
        <>
          {account}
          {sync}
        </>
      ),
    },
    ...(Platform.OS === 'web'
      ? [
          {
            id: 'shortcuts',
            label: 'Keyboard shortcuts',
            icon: 'shortcuts' as const,
            color: '#5856D6',
            group: true,
            render: () => (
              <GlassCard style={styles.card}>
                {SHORTCUT_LIST.map((s) => (
                  <View key={s.keys} style={styles.keyRow}>
                    <Text style={[styles.keys, { color: t.ink, borderColor: t.line }]}>{s.keys}</Text>
                    <Text style={{ color: t.mute, flex: 1 }}>{s.does}</Text>
                  </View>
                ))}
                <Text style={[t.type.small, { color: t.mute }]}>On a Mac, use ⌘ for Ctrl.</Text>
              </GlassCard>
            ),
          },
        ]
      : []),
    {
      id: 'about',
      label: 'About',
      icon: 'about',
      color: '#636366',
      sub: `Kompas ${version}`,
      group: Platform.OS !== 'web',
      render: () => (
        <GlassCard style={styles.card}>
          <Text style={{ color: t.mute }}>{`Kompas ${version}`}</Text>
          <Text style={{ color: t.mute }}>Your notes live in your OneDrive, in Apps/Kompas.</Text>
        </GlassCard>
      ),
    },
  ];

  return (
    <TabScreen title="Settings" header={null} back>
      {/* A new link opens its pane though the tab stayed mounted. */}
      <SettingsPanes key={pane} panes={panes} open={pane} />
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  inner: { padding: 14, gap: 12 },
  keyRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  keys: { minWidth: 110, fontWeight: '600', fontVariant: ['tabular-nums'] },
  code: { fontSize: 40, fontWeight: '700', letterSpacing: 4, textAlign: 'center' },
});
