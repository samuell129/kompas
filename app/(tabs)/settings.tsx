import { CalendarSettings } from '@/src/settings/CalendarSettings';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { getAuth } from '@/src/auth';
import { useSyncStatus } from '@/src/sync/syncStatus';
import { rememberAccountId } from '@/src/sync/syncEngine';
import { useNotesStore } from '@/src/notes/NotesContext';
import { useTheme } from '@/src/ui/useTheme';
import { AppearanceSettings } from '@/src/ui/AppearanceSettings';
import { TabScreen } from '@/src/ui/TabScreen';
import { GlassCard, Surface } from '@/src/ui/glass';
import { Button } from '@/src/ui/controls';
import { NameCard } from '@/src/settings/NameCard';
import { HabitsEditor } from '@/src/settings/HabitsEditor';
import { JournalQuestionsEditor, VitaminsEditor } from '@/src/settings/ListEditor';
import Constants from 'expo-constants';
import { SHORTCUT_LIST } from '@/src/ui/shortcuts';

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
  const { status, lastSync, conflicts, message, syncNow } = useSyncStatus();
  const store = useNotesStore();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [code, setCode] = useState<{ userCode: string; uri: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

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

  const signOut = async () => {
    await getAuth().signOut();
    setSignedIn(false);
    syncNow().catch(() => undefined); // status shows 'signed-out' right away
  };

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

  return (
    <TabScreen title="Settings" back>
      <ScrollView contentContainerStyle={styles.pad}>
        <NameCard />
        <HabitsEditor />
        <JournalQuestionsEditor />
        <VitaminsEditor />
        <CalendarSettings />
        <GlassCard style={styles.card}>
          <Text accessibilityRole="header" style={[t.type.section, { color: t.ink }]}>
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
          {code && Platform.OS !== 'web' && (
            <Surface style={styles.inner}>
              <Text style={{ color: t.mute }}>Enter this code on the Microsoft page:</Text>
              <Text selectable style={[styles.code, { color: t.ink }]}>
                {code.userCode}
              </Text>
              {btn(copied ? 'Copied' : 'Copy code', copy)}
              {btn('Open microsoft.com/devicelogin', () => Linking.openURL(code.uri || 'https://microsoft.com/devicelogin'), {
                secondary: true,
              })}
              <Text style={{ color: t.mute }}>Waiting for you to finish signing in…</Text>
            </Surface>
          )}
          {signedIn === true && btn('Sign out', signOut, { danger: true })}
        </GlassCard>

        <GlassCard style={styles.card}>
          <Text accessibilityRole="header" style={[t.type.section, { color: t.ink }]}>
            Sync
          </Text>
          <Text style={{ color: t.ink }}>{`Status: ${STATUS_TEXT[status] ?? status}`}</Text>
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

        <GlassCard style={styles.card}>
          <AppearanceSettings />
        </GlassCard>

        {Platform.OS === 'web' && (
          <GlassCard style={styles.card}>
            <Text accessibilityRole="header" style={[t.type.section, { color: t.ink }]}>
              Keyboard shortcuts
            </Text>
            {SHORTCUT_LIST.map((s) => (
              <View key={s.keys} style={styles.keyRow}>
                <Text style={[styles.keys, { color: t.ink, borderColor: t.line }]}>{s.keys}</Text>
                <Text style={{ color: t.mute, flex: 1 }}>{s.does}</Text>
              </View>
            ))}
            <Text style={[t.type.small, { color: t.mute }]}>On a Mac, use ⌘ for Ctrl.</Text>
          </GlassCard>
        )}

        <GlassCard style={styles.card}>
          <Text accessibilityRole="header" style={[t.type.section, { color: t.ink }]}>
            About
          </Text>
          <Text style={{ color: t.mute }}>{`Kompas ${Constants.expoConfig?.version ?? ''}`}</Text>
        </GlassCard>
      </ScrollView>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 16, paddingBottom: 24, gap: 14 },
  card: { gap: 12 },
  inner: { padding: 14, gap: 12 },
  keyRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  keys: { minWidth: 110, fontWeight: '600', fontVariant: ['tabular-nums'] },
  code: { fontSize: 40, fontWeight: '700', letterSpacing: 4, textAlign: 'center' },
});
