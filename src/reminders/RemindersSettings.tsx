// Settings → Reminders (owner's pick 31 Dec 2026, docs/mockups/reminders): turned on once on each device. The first
// step: messages reach the device. Reminders of tasks and the morning message come on top of it.
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useEventsActions } from '../calendar/EventsProvider';
import { HelperError } from '../calendar/helperClient';
import { Button } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { SECTION_HEADING } from '../ui/heading';
import { useTheme } from '../ui/useTheme';
import { deviceState, sendTest, turnOff, turnOn, type DeviceState } from './device';

/** The helper sends ten seconds after the tap. */
const RESULT_AFTER = 14_000;

const WHY: Partial<Record<DeviceState, { title: string; text: string }>> = {
  'home-screen': {
    title: 'Open Kompas from the Home Screen',
    text: 'The iPhone allows reminders only there. In Safari, tap Share, then Add to Home Screen, and turn them on in that Kompas.',
  },
  'pc-app': {
    title: 'Not in the PC app yet',
    text: 'For now, reminders come to your iPhone and to Kompas in a web browser.',
  },
  unsupported: { title: 'Not possible here', text: 'This browser cannot show messages from Kompas.' },
};

function explain(e: unknown): string {
  const kind = e instanceof HelperError ? e.kind : null;
  if (kind === 'offline') return 'This needs a connection. Try again when you are online.';
  if (kind === 'signed-out') return 'Sign in first, in Account & sync.';
  if (kind === 'not-set-up' || kind === 'failed') return 'The calendar helper does not know reminders yet. It needs its new version.';
  if (kind === 'not-member') return 'The calendar helper does not know this account.';
  return `That did not work: ${e instanceof Error ? e.message : String(e)}`;
}

export function RemindersSettings() {
  const t = useTheme();
  const { client } = useEventsActions();
  const [state, setState] = useState<DeviceState | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const check = useCallback(() => {
    deviceState().then(setState, () => setState('unsupported'));
  }, []);
  useEffect(() => {
    check();
    return () => clearTimeout(timer.current);
  }, [check]);

  const run = async (work: () => Promise<void>) => {
    clearTimeout(timer.current);
    setNote(null);
    setBusy(true);
    try {
      await work();
    } catch (e) {
      setNote({ text: explain(e), bad: true });
    } finally {
      setBusy(false);
    }
  };
  const on = () =>
    run(async () => {
      if (!client) throw new HelperError('not-set-up');
      setState(await turnOn(client));
    });
  const test = () =>
    run(async () => {
      if (!client) throw new HelperError('not-set-up');
      const before = await sendTest(client);
      setNote({ text: 'It comes in about 10 seconds. Lock the screen now to see it as a real reminder would come.' });
      timer.current = setTimeout(() => {
        client.reminders().then(
          ({ last }) => {
            if (!last || last.at === before) setNote({ text: 'Not sent yet. Give it a minute.' });
            else if (last.status === 201) setNote({ text: 'Sent. If nothing came, look at the notification settings of this device.' });
            else setNote({ text: `The message was not accepted (${last.status}). Turn reminders off and on, then try again.`, bad: true });
          },
          () => undefined, // the note above stays
        );
      }, RESULT_AFTER);
    });

  const why = state && WHY[state];
  const title = why?.title ?? (state === 'blocked' ? 'Blocked on this device' : 'Reminders on this device');
  return (
    <GlassCard style={styles.card}>
      <View style={styles.head}>
        <Text {...SECTION_HEADING} style={[t.type.section, styles.title, { color: state === 'blocked' ? t.danger : t.ink }]}>
          {title}
        </Text>
        {state === 'on' && <Text style={[styles.on, { color: t.mute }]}>On</Text>}
      </View>
      {why && <Text style={{ color: t.mute }}>{why.text}</Text>}
      {state === 'blocked' && (
        <Text style={{ color: t.mute }}>
          On an iPhone, open Settings, Notifications, Kompas, and turn on Allow Notifications. In a browser, allow notifications for this
          page. Then come back here.
        </Text>
      )}
      {state === 'off' && (
        <Text style={{ color: t.mute }}>
          Kompas can send messages to this device, also when it is closed. You will be asked to allow it.
        </Text>
      )}
      {state === 'on' && (
        <Text style={{ color: t.mute }}>For now you can only send yourself a test. Reminders of your tasks come in the next version.</Text>
      )}
      {note && (
        <Text accessibilityLiveRegion="polite" style={{ color: note.bad ? t.danger : t.ink }}>
          {note.text}
        </Text>
      )}
      {state === 'blocked' && <Button label="Check again" variant="secondary" onPress={check} />}
      {state === 'off' && <Button label="Turn on" onPress={on} disabled={busy} />}
      {state === 'on' && (
        <>
          <Button label="Send a test" onPress={test} disabled={busy} />
          <Button label="Turn off" variant="secondary" onPress={() => run(async () => setState(await turnOff()))} disabled={busy} />
        </>
      )}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { flex: 1 },
  on: { fontSize: 16 },
});
