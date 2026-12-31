// Settings → Reminders (owner's pick 31 Dec 2026, docs/mockups/reminders): turned on once on each device; what reminds
// is the same on all of them.
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { useEventsActions } from '../calendar/EventsProvider';
import { HelperError } from '../calendar/helperClient';
import { useSettings } from '../notes/NotesContext';
import { useSharedSettings } from '../settings/useSharedSettings';
import { Button, Chip } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { SECTION_HEADING } from '../ui/heading';
import { saveOrTell } from '../ui/notice';
import { TimeField } from '../ui/TimeField';
import { useTheme } from '../ui/useTheme';
import { deviceState, keepDevice, sendTest, turnOff, turnOn, type DeviceState } from './device';
import { BEFORE, readReminders, type ReminderSettings } from './settings';
import { pcBridge, pcList } from './pcReminders';
import { TEST } from './testMessage';
import { useNotSet } from './useNotSet';

/** The helper sends ten seconds after the tap. */
const RESULT_AFTER = 14_000;

const WHY: Partial<Record<DeviceState, { title: string; text: string }>> = {
  'home-screen': {
    title: 'Open Kompas from the Home Screen',
    text: 'The iPhone allows reminders only there. In Safari, tap Share, then Add to Home Screen, and turn them on in that Kompas.',
  },
  'pc-app': {
    title: 'This PC app is too old',
    text: 'Reminders on this PC need Kompas for the PC 1.3.0. Install the new version, then turn them on here.',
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
  const settings = useSettings();
  const { reminderDevices } = useSharedSettings();
  const notSet = useNotSet();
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
  const listDevice = () =>
    keepDevice(reminderDevices, (change) => settings.update((s) => ({ reminderDevices: change(s.reminderDevices) })));
  const on = () =>
    run(async () => {
      const now = await turnOn(client);
      setState(now);
      await listDevice();
    });
  const pc = pcBridge();
  const test = () =>
    run(async () => {
      if (pc) {
        pc.test(pcList([{ ...TEST, at: Date.now() }])[0]);
        setNote({ text: 'Sent. If nothing came, look in Windows Settings, System, Notifications, at Kompas and Do not disturb.' });
        return;
      }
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
  const card = (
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
          {pc
            ? 'Windows shows your reminders while Kompas is running, also when it is minimized. When Kompas is closed, none come.'
            : 'Kompas can send messages to this device, also when it is closed. You will be asked to allow it.'}
        </Text>
      )}
      {state === 'on' && (
        <Text style={{ color: t.mute }}>
          {pc
            ? 'They come while Kompas is running, also when it is minimized or offline. When Kompas is closed, none come.'
            : 'Reminders are set while Kompas is open and online. A change you make offline counts only once this device is online again.'}
        </Text>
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
          <Button
            label="Turn off"
            variant="secondary"
            onPress={() =>
              run(async () => {
                setState(await turnOff());
                await listDevice();
              })
            }
            disabled={busy}
          />
        </>
      )}
    </GlassCard>
  );
  return (
    <>
      {card}
      {notSet > 0 && (
        <GlassCard style={styles.card}>
          <Text style={[t.type.body, { color: t.ink }]}>
            {`${notSet} ${notSet === 1 ? 'reminder is' : 'reminders are'} not set yet. This device is offline; they will be set when it is online again.`}
          </Text>
        </GlassCard>
      )}
      {(state === 'on' || reminderDevices.length > 0) && <WhatReminds />}
    </>
  );
}

function WhatReminds() {
  const t = useTheme();
  const settings = useSettings();
  const { reminders } = useSharedSettings();
  const [time, setTime] = useState<string | null>(null); // what is being typed
  const save = (patch: Partial<ReminderSettings>) =>
    void saveOrTell('Reminders not saved', () => settings.update((s) => ({ reminders: { ...s.reminders, ...patch } })));
  const heading = (text: string) => (
    <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
      {text}
    </Text>
  );
  return (
    <>
      <GlassCard style={styles.card}>
        {heading('Tasks')}
        <View style={styles.row}>
          <Text style={[t.type.body, styles.title, { color: t.ink }]}>Tasks with a time</Text>
          <Switch accessibilityLabel="Tasks with a time" value={reminders.tasks} onValueChange={(tasks) => save({ tasks })} />
        </View>
        {reminders.tasks && (
          <View style={styles.chips}>
            {BEFORE.map((b) => (
              <Chip key={b.value} label={b.label} selected={reminders.before === b.value} onPress={() => save({ before: b.value })} />
            ))}
          </View>
        )}
        <Text style={[t.type.small, { color: t.mute }]}>Each task can have its own choice, on its Remind line.</Text>
      </GlassCard>
      <GlassCard style={styles.card}>
        {heading('Every morning')}
        <View style={styles.row}>
          <Text style={[t.type.body, styles.title, { color: t.ink }]}>Today’s tasks</Text>
          <Switch accessibilityLabel="Today’s tasks" value={reminders.morning} onValueChange={(morning) => save({ morning })} />
        </View>
        {reminders.morning && (
          <View style={styles.row}>
            <Text style={[t.type.body, styles.title, { color: t.ink }]}>At</Text>
            <View style={styles.time}>
              <TimeField
                label="Morning message time"
                value={time ?? reminders.at}
                onChange={setTime}
                onCommit={(v) => {
                  setTime(null); // a time that is no time goes back to the saved one
                  const at = readReminders({ at: v }).at;
                  if (at === v && v !== reminders.at) save({ at });
                }}
              />
            </View>
          </View>
        )}
        <Text style={[t.type.small, { color: t.mute }]}>One message with the day’s tasks. On a day without any, none comes.</Text>
      </GlassCard>
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { flex: 1 },
  on: { fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  time: { width: 100 },
});
