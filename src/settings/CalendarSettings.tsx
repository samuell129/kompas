// Settings → Calendar (spec 6 and 8.0): whether the helper is connected, which Google calendars show
// and their area, and the calendar new events go to. The choices are shared settings (both devices).
// Below them, iCal calendars added by their address (spec 2026-12-10), read only.
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Linking, Platform, StyleSheet, Switch, Text, View } from 'react-native';
import { useCalendarList, useEventsActions, useIcalStatus, useMonthEvents } from '../calendar/EventsProvider';
import { HelperError } from '../calendar/helperClient';
import { icalName } from '../calendar/ical';
import { useSettings } from '../notes/NotesContext';
import { Button, Chip, TextField } from '../ui/controls';
import { PeopleSection } from './PeopleSection';
import { confirmAction } from '../ui/confirm';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { dayKey } from '../days/dates';
import { CALENDAR_AREAS, nextIcalColor, normalizeIcalUrl, type CalendarChoice, type IcalCalendar } from './sharedSettings';
import { useSharedSettings } from './useSharedSettings';
import { SECTION_HEADING } from '../ui/heading';

export const SETUP_GUIDE_URL = 'https://github.com/samuell129/kompas/blob/main/docs/calendar-helper-setup.md';

/** The local month ('YYYY-MM'), like the rest of the calendar; not UTC, which is a month behind just after midnight on the 1st. */
export const thisMonth = () => dayKey(new Date()).slice(0, 7);

export function CalendarSettings() {
  const t = useTheme();
  const settings = useSettings();
  const shared = useSharedSettings();
  const [month] = useState(thisMonth);
  const { status } = useMonthEvents([month]); // loads the calendar list too
  const { client, refresh } = useEventsActions();
  const calendars = useCalendarList();
  const [driveId, setDriveId] = useState<string | null>(null);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [setUp, setSetUp] = useState(true); // whoami: false when the helper lacks a secret or its storage
  const [waiting, setWaiting] = useState(false); // Connect opened the browser; not live yet
  const [tried, setTried] = useState(false); // Done was pressed
  const [connected, setConnected] = useState(false); // live after Connect: the "may take a minute" note
  const [error, setError] = useState<string | null>(null);

  const save = (patch: Parameters<typeof settings.update>[0]) =>
    settings.update(patch).catch((e: unknown) => setError(`Not saved: ${e instanceof Error ? e.message : String(e)}`));

  const choice = (id: string): CalendarChoice => shared.calendars.find((c) => c.id === id) ?? { id, show: true };
  const setChoice = (id: string, change: Partial<CalendarChoice>) => {
    const next: CalendarChoice = { ...choice(id), ...change };
    if (next.area === undefined) delete next.area;
    void save({ calendars: [...shared.calendars.filter((c) => c.id !== id), next] });
  };

  const newEventsTo = shared.newEventCalendar || calendars.find((c) => c.primary)?.id || '';

  const showId = status === 'not-set-up' || status === 'not-member';
  const notSetUp = status === 'not-set-up' || !setUp;
  useEffect(() => {
    if (!client || !showId) return;
    let live = true;
    client.whoami().then(
      (w) => {
        if (!live) return;
        setDriveId(w.driveId);
        setSetUp(w.setUp !== false);
        setDriveError(null);
      },
      () => live && setDriveError("Couldn't reach the helper."),
    );
    return () => {
      live = false;
    };
  }, [client, showId, status]); // asked again on every status change, so setUp stays current

  const knowsOwner = status === 'live' || status === 'google-not-connected' || status === 'google-auth';
  useEffect(() => {
    if (!client || !knowsOwner) return;
    let live = true;
    client.whoami().then(
      (w) => live && setIsOwner(w.role === 'owner'),
      () => live && setIsOwner(false),
    );
    return () => {
      live = false;
    };
  }, [client, knowsOwner]);

  // Live after Connect: the approve step ends and a note says the calendars may take a minute. (Adjusted while
  // rendering, when the status changes, rather than in an effect.)
  const [seenStatus, setSeenStatus] = useState(status);
  if (status !== seenStatus) {
    setSeenStatus(status);
    setConnected(status === 'live' && waiting);
    if (status === 'live') {
      setWaiting(false);
      setTried(false);
    }
  }

  const connect = async () => {
    setError(null);
    let url: string;
    try {
      url = await client!.connectGoogle();
    } catch {
      return setError("Couldn't reach the helper.");
    }
    // On the web a new window opened after an await is blocked (Safari, Home-Screen apps): use this tab.
    // The helper's success page links back to Kompas, and Settings reads the status again on load.
    if (Platform.OS === 'web') window.location.assign(url);
    else {
      try {
        await Linking.openURL(url);
      } catch {
        return setError("Couldn't open the browser.");
      }
    }
    setWaiting(true);
    setTried(false);
  };
  const done = async () => {
    await refresh([month]);
    setTried(true);
  };
  const disconnect = () =>
    confirmAction(
      'Disconnect Google Calendar?',
      'Kompas stops showing your Google events. Your calendar itself does not change.',
      'Disconnect',
      () =>
        void client!.disconnectGoogle().then(
          () => {
            setWaiting(false);
            setTried(false);
            setConnected(false);
            return refresh([month]);
          },
          () => setError("Couldn't reach the helper."),
        ),
    );

  const approveStep = waiting && (
    <>
      <Text style={{ color: t.mute }}>Approve in the browser, then come back.</Text>
      <Button label="Done" variant="secondary" onPress={() => void done()} />
      {tried && <Text style={{ color: t.mute }}>Not connected yet.</Text>}
    </>
  );
  const connectButton = <Button label="Connect Google Calendar" onPress={() => void connect()} />;

  const guide = <Button label="How to set it up" variant="secondary" onPress={() => void Linking.openURL(SETUP_GUIDE_URL)} />;

  return (
    <GlassCard style={styles.card}>
      <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
        Calendar
      </Text>

      {!client && (
        <>
          <Text style={{ color: t.mute }}>The calendar helper is not set up yet.</Text>
          {guide}
        </>
      )}
      {client && status === 'live' && (
        <>
          <Text style={{ color: t.ink }}>Connected</Text>
          {connected && <Text style={{ color: t.mute }}>Connected. Calendars may take a minute to appear.</Text>}
          <Button label="Disconnect Google Calendar" variant="secondary" onPress={disconnect} />
        </>
      )}
      {client && status === 'loading' && <Text style={{ color: t.mute }}>Connecting…</Text>}
      {client && status === 'offline' && <Text style={{ color: t.mute }}>Offline: the helper can not be reached.</Text>}
      {client && status === 'signed-out' && <Text style={{ color: t.mute }}>Sign in with Microsoft first.</Text>}
      {client && status === 'failed' && <Text style={{ color: t.danger }}>The helper did not answer as expected.</Text>}
      {client && status === 'google-auth' && (
        <>
          <Text style={{ color: t.danger }}>Google access needs renewing.</Text>
          {connectButton}
          {approveStep}
        </>
      )}
      {client && status === 'google-not-connected' && (
        <>
          {connectButton}
          {approveStep}
        </>
      )}
      {client && showId && (
        <>
          <Text style={{ color: t.mute }}>
            {notSetUp
              ? 'The helper is not set up yet. Your Kompas id (for OWNER_DRIVE_ID):'
              : 'You are not on this Kompas yet. Send this id to the person who invited you:'}
          </Text>
          {driveId && (
            <View style={styles.row}>
              <Text selectable style={{ color: t.ink, flexShrink: 1 }}>
                {driveId}
              </Text>
              <Button
                label="Copy"
                accessibilityLabel="Copy Kompas id"
                variant="secondary"
                onPress={() => void Clipboard.setStringAsync(driveId)}
              />
            </View>
          )}
          {driveError && <Text style={{ color: t.danger }}>{driveError}</Text>}
          {notSetUp && guide}
        </>
      )}

      {client && calendars.length > 0 && (
        <View style={{ gap: t.space.md }}>
          {calendars.map((c) => {
            const ch = choice(c.id);
            return (
              <View key={c.id} style={{ gap: 6 }}>
                <View style={styles.row}>
                  <View style={[styles.swatch, { backgroundColor: c.color || t.mute }]} />
                  <Text style={{ color: t.ink, flex: 1 }}>{c.name}</Text>
                  <Switch accessibilityLabel={`Show ${c.name}`} value={ch.show} onValueChange={(show) => setChoice(c.id, { show })} />
                </View>
                <View style={styles.chips}>
                  {CALENDAR_AREAS.map((a) => (
                    <Chip
                      key={a.id}
                      label={a.name}
                      accessibilityLabel={`${c.name}: ${a.name}`}
                      selected={ch.area === a.id}
                      onPress={() => setChoice(c.id, { area: ch.area === a.id ? undefined : a.id })}
                    />
                  ))}
                </View>
              </View>
            );
          })}
          <Text style={[t.type.small, { color: t.mute }]}>New events go to</Text>
          <View style={styles.chips}>
            {calendars.map((c) => (
              <Chip
                key={c.id}
                label={c.name}
                accessibilityLabel={`New events go to ${c.name}`}
                selected={newEventsTo === c.id}
                onPress={() => void save({ newEventCalendar: c.id })}
              />
            ))}
          </View>
        </View>
      )}
      {client && isOwner && knowsOwner && <PeopleSection />}
      {client && <IcalSection save={save} />}
      {error && <Text style={{ color: t.danger }}>{error}</Text>}
    </GlassCard>
  );
}

const PASTE = 'Paste an iCal address (https:// or webcal://)';
const newId = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');

function IcalSection({ save }: { save: (patch: { icalCalendars: IcalCalendar[] }) => Promise<unknown> }) {
  const t = useTheme();
  const shared = useSharedSettings();
  const settings = useSettings();
  const { client } = useEventsActions();
  const status = useIcalStatus();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const list = shared.icalCalendars;

  const change = (id: string, patch: Partial<IcalCalendar>) =>
    void save({
      icalCalendars: list.map((c) => {
        if (c.id !== id) return c;
        const next = { ...c, ...patch };
        if (next.area === undefined) delete next.area;
        return next;
      }),
    });

  const add = async () => {
    setProblem(null);
    const url = normalizeIcalUrl(text);
    if (!url) return setProblem(PASTE);
    if (list.some((c) => c.url === url)) return setProblem('Already added');
    setBusy(true);
    let ics: string;
    try {
      ics = await client!.ical(url);
    } catch (e) {
      const kind = e instanceof HelperError ? e.kind : null;
      setProblem(
        kind === 'not-calendar'
          ? 'That address is not an iCal calendar'
          : kind === 'too-large'
            ? 'That calendar is too large (over 5 MB)'
            : "Couldn't reach that address",
      );
      return setBusy(false);
    }
    const name = icalName(ics) ?? new URL(url).hostname;
    try {
      // Not `save`: a failed save is said here, and the address stays to try again.
      await settings.update({ icalCalendars: [...list, { id: newId(), url, name, color: nextIcalColor(list), show: true }] });
      setText('');
    } catch {
      setProblem("Couldn't save — try again.");
    } finally {
      setBusy(false);
    }
  };

  const remove = (c: IcalCalendar) =>
    confirmAction(
      `Remove ${c.name}?`,
      'Its events leave Kompas; the calendar itself does not change.',
      'Remove',
      () => void save({ icalCalendars: list.filter((x) => x.id !== c.id) }),
    );

  return (
    <View style={{ gap: t.space.md }}>
      <Text {...SECTION_HEADING} style={[t.type.small, { color: t.mute }]}>
        iCal calendars
      </Text>
      {list.map((c) => (
        <View key={c.id} style={{ gap: 6 }}>
          <View style={styles.row}>
            <View style={[styles.swatch, { backgroundColor: c.color }]} />
            <Text style={{ color: t.ink, flex: 1 }}>{c.name}</Text>
            <Switch accessibilityLabel={`Show ${c.name}`} value={c.show} onValueChange={(show) => change(c.id, { show })} />
          </View>
          <View style={styles.chips}>
            {CALENDAR_AREAS.map((a) => (
              <Chip
                key={a.id}
                label={a.name}
                accessibilityLabel={`${c.name}: ${a.name}`}
                selected={c.area === a.id}
                onPress={() => change(c.id, { area: c.area === a.id ? undefined : a.id })}
              />
            ))}
            <Button label="Remove" accessibilityLabel={`Remove ${c.name}`} variant="secondary" onPress={() => remove(c)} />
          </View>
          {c.show && status[c.id] === 'failed' && (
            <Text style={[t.type.small, { color: t.danger }]}>Couldn&apos;t read this calendar just now.</Text>
          )}
        </View>
      ))}
      <View style={styles.row}>
        <TextField
          accessibilityLabel={PASTE}
          placeholder={PASTE}
          value={text}
          onChangeText={setText}
          autoCapitalize="none"
          autoCorrect={false}
          containerStyle={{ flex: 1 }}
        />
        <Button label="Add" onPress={() => void add()} disabled={busy || !text.trim()} />
      </View>
      {problem && <Text style={{ color: t.danger }}>{problem}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  swatch: { width: 12, height: 12, borderRadius: 6 },
});
