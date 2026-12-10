// Settings → Calendar (spec 6 and 8.0): whether the helper is connected, which Google calendars show
// and their area, and the calendar new events go to. The choices are shared settings (both devices).
// Below them, iCal calendars added by their address (spec 2026-12-10), read only.
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, StyleSheet, Switch, Text, View } from 'react-native';
import { useCalendarList, useEventsActions, useIcalStatus, useMonthEvents } from '../calendar/EventsProvider';
import { HelperError } from '../calendar/helperClient';
import { icalName } from '../calendar/ical';
import { useSettings } from '../notes/NotesContext';
import { Button, Chip, TextField } from '../ui/controls';
import { confirmAction } from '../ui/confirm';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { AREAS, nextIcalColor, normalizeIcalUrl, type CalendarChoice, type IcalCalendar } from './sharedSettings';
import { useSharedSettings } from './useSharedSettings';

export const SETUP_GUIDE_URL = 'https://github.com/samuell129/kompas/blob/main/docs/calendar-helper-setup.md';

const thisMonth = () => new Date().toISOString().slice(0, 7);

export function CalendarSettings() {
  const t = useTheme();
  const settings = useSettings();
  const shared = useSharedSettings();
  const [month] = useState(thisMonth);
  const { status } = useMonthEvents([month]); // loads the calendar list too
  const { client } = useEventsActions();
  const calendars = useCalendarList();
  const [driveId, setDriveId] = useState<string | null>(null);
  const [driveError, setDriveError] = useState<string | null>(null);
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

  const showDriveId = async () => {
    setDriveError(null);
    try {
      setDriveId((await client!.whoami()).driveId);
    } catch {
      setDriveError('The helper did not answer. OWNER_DRIVE_ID may be set already.');
    }
  };

  const guide = <Button label="How to set it up" variant="secondary" onPress={() => void Linking.openURL(SETUP_GUIDE_URL)} />;

  return (
    <GlassCard style={styles.card}>
      <Text accessibilityRole="header" style={[t.type.section, { color: t.ink }]}>
        Calendar
      </Text>

      {!client && (
        <>
          <Text style={{ color: t.mute }}>The calendar helper is not set up yet.</Text>
          {guide}
        </>
      )}
      {client && status === 'live' && <Text style={{ color: t.ink }}>Connected</Text>}
      {client && status === 'loading' && <Text style={{ color: t.mute }}>Connecting…</Text>}
      {client && status === 'offline' && <Text style={{ color: t.mute }}>Offline: the helper can not be reached.</Text>}
      {client && status === 'signed-out' && <Text style={{ color: t.mute }}>Sign in with Microsoft first.</Text>}
      {client && status === 'failed' && <Text style={{ color: t.danger }}>The helper did not answer as expected.</Text>}
      {client && status === 'google-auth' && (
        <>
          <Text style={{ color: t.danger }}>Google access needs renewing.</Text>
          <Text style={{ color: t.mute }}>Do step 5 of the setup guide again.</Text>
          {guide}
        </>
      )}
      {client && (status === 'not-set-up' || status === 'not-member') && (
        <>
          <Text style={{ color: t.mute }}>
            {status === 'not-member'
              ? 'Not your account: this Microsoft account is not the one the helper was set up for.'
              : 'The helper does not know your OneDrive yet (setup guide, step 6).'}
          </Text>
          <Button label="Show my drive id" variant="secondary" onPress={() => void showDriveId()} />
          {driveId && (
            <View style={styles.row}>
              <Text selectable style={{ color: t.ink, flexShrink: 1 }}>
                {driveId}
              </Text>
              <Button
                label="Copy"
                accessibilityLabel="Copy drive id"
                variant="secondary"
                onPress={() => void Clipboard.setStringAsync(driveId)}
              />
            </View>
          )}
          {driveError && <Text style={{ color: t.danger }}>{driveError}</Text>}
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
                  {AREAS.map((a) => (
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
    try {
      const ics = await client!.ical(url);
      const name = icalName(ics) ?? new URL(url).hostname;
      await save({ icalCalendars: [...list, { id: newId(), url, name, color: nextIcalColor(list), show: true }] });
      setText('');
    } catch (e) {
      const kind = e instanceof HelperError ? e.kind : null;
      setProblem(
        kind === 'not-calendar'
          ? 'That address is not an iCal calendar'
          : kind === 'too-large'
            ? 'That calendar is too large (over 5 MB)'
            : "Couldn't reach that address",
      );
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
      <Text accessibilityRole="header" style={[t.type.small, { color: t.mute }]}>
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
            {AREAS.map((a) => (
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
