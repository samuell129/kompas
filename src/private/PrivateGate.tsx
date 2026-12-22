// The door to Private (docs/mockups/folders.png): set the one password the first time (and save the
// recovery key, shown once), or unlock with the password or the recovery key. One unlock opens every
// private folder until Lock now, 5 minutes without use, or the app going to the background.
import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { useSettings } from '../notes/NotesContext';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useSyncStatus } from '../sync/syncStatus';
import { Button, TextField } from '../ui/controls';
import { OnCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { lockPrivate, useOpenPrivate } from './privateSession';
import {
  MIN_PASSWORD,
  PASSWORD_ROUNDS,
  changePassword,
  createVault,
  unlockWithPassword,
  unlockWithRecovery,
  vaultSupported,
  type VaultHeader,
} from './vaultCrypto';
import { SECTION_HEADING } from '../ui/heading';

type Mode = 'password' | 'recovery' | 'newPassword';

export function PrivateGate({ onOpened, rounds = PASSWORD_ROUNDS }: { onOpened?: () => void; rounds?: number }) {
  const t = useTheme();
  const { vault: header, vaultOther } = useSharedSettings();
  const sync = useSyncStatus();
  const settings = useSettings();
  const open = useOpenPrivate();
  const [mode, setMode] = useState<Mode>('password');
  const [text, setText] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [made, setMade] = useState<{ recoveryKey: string; key: CryptoKey; header: VaultHeader } | null>(null);
  const [saved, setSaved] = useState(false);
  const [recovered, setRecovered] = useState<{ key: CryptoKey; header: VaultHeader } | null>(null);

  if (!vaultSupported()) {
    return (
      <Text style={[t.type.body, { color: t.mute }]}>
        Private folders open in the web app or the PC app; this device can’t decrypt them.
      </Text>
    );
  }

  const field = (label: string, value: string, set: (v: string) => void, submit: () => void, secure = true) => (
    <TextField
      value={value}
      onChangeText={(v) => {
        set(v);
        setError('');
      }}
      onSubmitEditing={submit}
      placeholder={label}
      accessibilityLabel={label}
      secureTextEntry={secure}
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete="off"
      {...(Platform.OS === 'web' ? ({ dataSet: { lpignore: 'true' } } as object) : {})}
    />
  );

  const work = async (job: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await job();
    } finally {
      setBusy(false);
    }
  };

  // --- First time: set the password, then the recovery key, shown once.
  if (!header) {
    if (made) {
      return (
        <View style={{ gap: t.space.sm }} testID="private-recovery">
          <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
            Your recovery key
          </Text>
          <Text style={[t.type.body, { color: t.mute }]}>
            If you forget the password, this key is the only way back in. Without the password or this key, private notes can’t be opened by
            anyone, not even you. Write it down or keep it in a password manager.
          </Text>
          <Text
            selectable
            accessibilityLabel={`Recovery key ${made.recoveryKey}`}
            style={[styles.key, { color: t.ink, borderColor: t.line }]}
          >
            {made.recoveryKey}
          </Text>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: saved }}
            accessibilityLabel="I saved the recovery key"
            onPress={() => setSaved(!saved)}
            style={[styles.row, { gap: 10, paddingVertical: 6 }]}
          >
            <View style={[styles.box, { borderColor: saved ? t.fill : t.line, backgroundColor: saved ? t.fill : 'transparent' }]}>
              {saved && <Text style={{ color: '#fff', fontSize: 13, lineHeight: 15, fontWeight: '700' }}>✓</Text>}
            </View>
            <Text style={[t.type.body, { color: t.ink }]}>I saved the recovery key</Text>
          </Pressable>
          <Button
            label="Continue"
            disabled={!saved || busy}
            onPress={() =>
              work(async () => {
                let taken = false;
                await settings.update((now) => {
                  taken = !!now.vault; // it arrived from the other device just now: never written over
                  return taken ? {} : { vault: made.header };
                });
                setMade(null);
                if (taken) return setError('A password was already set on your other device. Unlock with that one.');
                await open(made.key);
                onOpened?.();
              })
            }
            style={{ alignSelf: 'flex-start' }}
          />
        </View>
      );
    }
    // Another device may have set the password already: a second one would open only its own notes.
    if (!sync.lastSync) {
      const why =
        sync.status === 'signed-out'
          ? 'Sign in to OneDrive in Settings first.'
          : sync.status === 'offline'
            ? 'You are offline now; the password can be set once a sync has finished.'
            : 'The password can be set once the sync has finished.';
      return (
        <View style={{ gap: t.space.sm }} testID="private-wait">
          <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
            Set a password for Private
          </Text>
          <Text
            style={[t.type.body, { color: t.mute }]}
          >{`Kompas first checks OneDrive for a password you set on another device. ${why}`}</Text>
          {sync.status !== 'signed-out' && (
            <Button
              label={sync.status === 'syncing' ? 'Syncing…' : 'Sync now'}
              variant="secondary"
              disabled={sync.status === 'syncing'}
              onPress={() => void sync.syncNow()}
              style={{ alignSelf: 'flex-start' }}
            />
          )}
        </View>
      );
    }
    const create = () =>
      work(async () => {
        if (text.length < MIN_PASSWORD) return setError(`At least ${MIN_PASSWORD} characters.`);
        if (text !== again) return setError("The two passwords don't match.");
        const v = await createVault(text, rounds);
        setMade({ recoveryKey: v.recoveryKey, key: v.key, header: v.header });
        setText('');
        setAgain('');
      });
    return (
      <View style={{ gap: t.space.sm }} testID="private-setup">
        <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
          Set a password for Private
        </Text>
        <Text style={[t.type.body, { color: t.mute }]}>
          One password opens every private folder. Their notes are encrypted on this device before they reach OneDrive.
        </Text>
        {field(`Password (at least ${MIN_PASSWORD} characters)`, text, setText, create)}
        {field('Password again', again, setAgain, create)}
        {!!error && <Text style={[t.type.small, { color: t.danger }]}>{error}</Text>}
        <Button label={busy ? 'Setting…' : 'Set password'} disabled={busy} onPress={create} style={{ alignSelf: 'flex-start' }} />
      </View>
    );
  }

  // --- After the recovery key: a new password (or not now).
  if (mode === 'newPassword' && recovered) {
    const saveNew = () =>
      work(async () => {
        if (text.length < MIN_PASSWORD) return setError(`At least ${MIN_PASSWORD} characters.`);
        if (text !== again) return setError("The two passwords don't match.");
        const next = await changePassword(recovered.header, recovered.key, text, rounds);
        const swap = (h: VaultHeader) => (h.salt === recovered.header.salt ? next : h);
        await settings.update((now) => ({ vault: now.vault && swap(now.vault), vaultOther: now.vaultOther.map(swap) }));
        await open(recovered.key);
        onOpened?.();
      });
    return (
      <View style={{ gap: t.space.sm }}>
        <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
          Set a new password
        </Text>
        <Text style={[t.type.body, { color: t.mute }]}>
          The old password stops working in Kompas. It still opens an old copy of your files, if someone who knows it has one.
        </Text>
        {field(`New password (at least ${MIN_PASSWORD} characters)`, text, setText, saveNew)}
        {field('New password again', again, setAgain, saveNew)}
        {!!error && <Text style={[t.type.small, { color: t.danger }]}>{error}</Text>}
        <View style={[styles.row, { gap: 8 }]}>
          <Button label="Save password" disabled={busy} onPress={saveNew} />
          <Button label="Not now" variant="secondary" onPress={() => work(async () => (await open(recovered.key), onOpened?.()))} />
        </View>
      </View>
    );
  }

  const recovery = mode === 'recovery';
  const unlock = () =>
    work(async () => {
      if (!text.trim()) return;
      let found: { key: CryptoKey; header: VaultHeader } | null = null;
      for (const h of [header, ...vaultOther]) {
        const key = recovery ? await unlockWithRecovery(h, text) : await unlockWithPassword(h, text);
        if (key) {
          found = { key, header: h };
          break;
        }
      }
      if (!found) return setError(recovery ? "That recovery key doesn't open Private." : 'Wrong password.');
      setText('');
      if (recovery) {
        setRecovered(found);
        setMode('newPassword');
        return;
      }
      await open(found.key);
      onOpened?.();
    });
  return (
    <View style={{ gap: t.space.sm }} testID="private-unlock">
      {field(recovery ? 'Recovery key' : 'Password', text, setText, unlock, !recovery)}
      {!!error && <Text style={[t.type.small, { color: t.danger }]}>{error}</Text>}
      <View style={[styles.row, { gap: 12, flexWrap: 'wrap' }]}>
        <Button label={busy ? 'Unlocking…' : 'Unlock'} disabled={busy} onPress={unlock} />
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setMode(recovery ? 'password' : 'recovery');
            setText('');
            setError('');
          }}
          hitSlop={8}
        >
          <Text style={[t.type.body, { color: t.link }]}>
            {recovery ? 'Use the password' : 'Forgot the password? Use the recovery key'}
          </Text>
        </Pressable>
      </View>
      <Text style={[t.type.small, { color: t.mute }]}>Unlocks all private folders.</Text>
    </View>
  );
}

/** Shown over private notes while open: they lock by themselves, or now. */
export function PrivateBanner() {
  const t = useTheme();
  return (
    <View
      testID="private-banner"
      style={[styles.row, styles.banner, { gap: 10, borderColor: t.line, backgroundColor: t.solidCard }]}
    >
      <Text style={[t.type.body, { color: t.ink, flex: 1 }]}>Private unlocked. Locks after 5 min without use.</Text>
      <OnCard>
        <Button label="Lock now" variant="secondary" onPress={lockPrivate} />
      </OnCard>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  key: {
    fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }),
    fontSize: 17,
    letterSpacing: 1,
    padding: 12,
    borderWidth: 1,
    borderRadius: 10,
  },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  banner: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8, flexWrap: 'wrap' },
});
