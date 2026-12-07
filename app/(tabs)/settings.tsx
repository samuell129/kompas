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

  const btn = (label: string, onPress: () => void, opts: { disabled?: boolean; danger?: boolean } = {}) => (
    <Pressable
      accessibilityRole="button"
      disabled={opts.disabled}
      onPress={onPress}
      style={[styles.btn, { backgroundColor: opts.danger ? t.danger : t.tint, opacity: opts.disabled ? 0.5 : 1 }]}>
      <Text style={styles.btnText}>{label}</Text>
    </Pressable>
  );

  return (
    <TabScreen title="Settings">
      <ScrollView contentContainerStyle={styles.pad}>
        <Text style={[styles.h, { color: t.text }]}>Account</Text>
        {signedIn === null && <ActivityIndicator />}
        {signedIn === false && !code && (
          <>
            <Text style={{ color: t.muted }}>Sign in with Microsoft to sync notes through OneDrive.</Text>
            {error && <Text style={{ color: t.danger }}>{error}</Text>}
            {btn(error ? 'Try again' : 'Sign in', signIn, { disabled: busy })}
          </>
        )}
        {code && Platform.OS !== 'web' && (
          <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
            <Text style={{ color: t.muted }}>Enter this code on the Microsoft page:</Text>
            <Text selectable style={[styles.code, { color: t.text }]}>
              {code.userCode}
            </Text>
            {btn(copied ? 'Copied' : 'Copy code', copy)}
            {btn('Open microsoft.com/devicelogin', () =>
              Linking.openURL(code.uri || 'https://microsoft.com/devicelogin'),
            )}
            <Text style={{ color: t.muted }}>Waiting for you to finish signing in…</Text>
          </View>
        )}
        {signedIn === true && btn('Sign out', signOut, { danger: true })}

        <Text style={[styles.h, { color: t.text }]}>Sync</Text>
        <Text style={{ color: t.text }}>{`Status: ${STATUS_TEXT[status] ?? status}`}</Text>
        {status === 'error' && message && <Text style={{ color: t.danger }}>{message}</Text>}
        <Text
          style={{ color: t.muted }}>{`Last sync: ${lastSync ? new Date(lastSync).toLocaleString() : 'never'}`}</Text>
        {btn('Sync now', () => syncNow().catch(() => undefined), {
          disabled: status === 'syncing' || signedIn === false,
        })}
        {conflicts > 0 && (
          <Pressable accessibilityRole="button" onPress={() => router.push('/conflicts')}>
            <Text
              style={{
                color: t.danger,
                fontSize: 16,
              }}>{`${conflicts} ${conflicts === 1 ? 'conflict' : 'conflicts'} — tap to resolve`}</Text>
          </Pressable>
        )}

        <AppearanceSettings />
      </ScrollView>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 16, gap: 12 },
  h: { fontSize: 20, fontWeight: '700', marginTop: 8 },
  btn: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 10, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  card: { padding: 16, borderRadius: 12, borderWidth: 1, gap: 12 },
  code: { fontSize: 40, fontWeight: '700', letterSpacing: 4, textAlign: 'center' },
});
