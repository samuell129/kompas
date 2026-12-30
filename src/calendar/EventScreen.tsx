// One Google event (spec 8.10): view, create, change and delete. A repeating event asks "This event
// or all events?" first. Editing needs the helper and a connection; otherwise the fields only show.
import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { dayKey, isRealDate } from '../days/dates';
import { ICAL_PREFIX } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { Button, Chip, TextField } from '../ui/controls';
import { TimeField } from '../ui/TimeField';
import { confirmDelete } from '../ui/confirm';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { newEventCalendarOf, toGoogle, type CalEvent } from './event';
import { monthsCovering, useCalendarList, useEventsActions, useLoadedEvent, useMonthEvents, type EventsStatus } from './EventsProvider';
import { HelperError } from './helperClient';
import { ScopeDialog, type Scope } from './ScopeDialog';
import { LinksIn } from '../ui/LinksIn';
import { PageScroll } from '../ui/PageScroll';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

interface Draft {
  title: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  allDay: boolean;
  calendarId: string;
  location: string;
  description: string;
}

function draftOf(e: CalEvent): Draft {
  return {
    title: e.title === '(No title)' ? '' : e.title,
    startDate: e.start.slice(0, 10),
    startTime: e.allDay ? '09:00' : e.start.slice(11, 16),
    endDate: e.end.slice(0, 10),
    endTime: e.allDay ? '10:00' : e.end.slice(11, 16),
    allDay: e.allDay,
    calendarId: e.calendarId,
    location: e.location ?? '',
    description: e.description ?? '',
  };
}

const newDraft = (day: string): Draft => ({
  title: '',
  startDate: day,
  startTime: '09:00',
  endDate: day,
  endTime: '10:00',
  allDay: false,
  calendarId: '',
  location: '',
  description: '',
});

/** Why events can't be edited now (null while loading). */
export function readOnlyNote(status: EventsStatus): string | null {
  switch (status) {
    case 'loading':
      return null;
    case 'offline':
      return 'Editing events needs a connection';
    case 'not-set-up':
    case 'google-not-connected':
      return 'Calendar not connected — see Settings';
    case 'google-auth':
      return 'Google access needs renewing — see Settings';
    case 'signed-out':
      return 'Sign in to OneDrive to edit events';
    case 'not-member':
      return 'Not on this Kompas yet — see Settings';
    default:
      return 'Editing events is not possible right now';
  }
}

/** What to show when a helper call failed. */
export function errorText(e: unknown): string {
  const kind = e instanceof HelperError ? e.kind : 'failed';
  if (kind === 'gone') return 'This event is gone';
  if (kind === 'offline') return 'Editing events needs a connection';
  if (kind === 'google-auth') return 'Google access needs renewing — see Settings';
  return 'Saving failed — try again';
}

/** Checks the draft; returns the event to send, or the problem to show. */
function checked(d: Draft): { event: Pick<CalEvent, 'title' | 'start' | 'end' | 'allDay'> } | { problem: string } {
  if (!isRealDate(d.startDate) || !isRealDate(d.endDate)) return { problem: 'Not a date' };
  if (!d.allDay && (!TIME.test(d.startTime) || !TIME.test(d.endTime))) return { problem: 'Not a time' };
  const start = d.allDay ? d.startDate : `${d.startDate} ${d.startTime}`;
  const end = d.allDay ? d.endDate : `${d.endDate} ${d.endTime}`;
  if (end < start) return { problem: 'Ends before it starts' };
  return { event: { title: d.title.trim(), start, end, allDay: d.allDay } };
}

/** Where new events go: the chosen calendar if it still exists, else the primary one, else the first. */
export { newEventCalendarOf };

export function EventScreen({ calendarId, id, date, onDone }: { calendarId?: string; id?: string; date?: string; onDone: () => void }) {
  const t = useTheme();
  const isNew = !id;
  const today = dayKey(new Date());
  const day = date && isRealDate(date) ? date : today;
  const { status } = useMonthEvents(monthsCovering(day, day));
  const { client, refresh, canEdit } = useEventsActions();
  const calendars = useCalendarList();
  const settings = useSharedSettings();
  const event = useLoadedEvent(calendarId ?? '', id ?? '');

  const [draft, setDraft] = useState<Draft | null>(() => (isNew ? newDraft(day) : null));
  // The event can arrive after the screen opens (its month loading): fill the fields once then.
  if (!draft && event) setDraft(draftOf(event));
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<'change' | 'delete' | null>(null);

  const fallback = newEventCalendarOf(calendars, settings.newEventCalendar);
  // An iCal calendar's event: shown, never edited (spec 2026-12-10), even once it is no longer loaded.
  const fromIcal = !!event?.readOnly || (calendarId ?? '').startsWith(ICAL_PREFIX);
  // A new event needs a calendar to go to; with none listed it can't be saved.
  const noCalendar = isNew && !(draft?.calendarId || fallback);
  const editable = canEdit && !busy && !fromIcal;

  if (!draft) {
    return (
      <View style={styles.content}>
        <Text style={{ color: t.onWall2 }}>
          {status === 'loading' ? 'Loading…' : 'This event is not on this device — open it from the calendar.'}
        </Text>
      </View>
    );
  }

  const set = (patch: Partial<Draft>) => {
    setDraft({ ...draft, ...patch });
    setProblem(null);
  };
  const cal = draft.calendarId || fallback;
  const months = () => {
    const m = monthsCovering(draft.startDate, draft.endDate);
    if (event) for (const x of monthsCovering(event.start.slice(0, 10), event.end.slice(0, 10))) if (!m.includes(x)) m.push(x);
    return m;
  };

  const run = async (job: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await job();
      await refresh(months());
      onDone();
    } catch (e) {
      setProblem(errorText(e));
      if (e instanceof HelperError && e.kind === 'gone') void refresh(months());
    } finally {
      setBusy(false);
    }
  };

  const save = (scope?: Scope) => {
    if (!client || noCalendar) return;
    const c = checked(draft);
    if ('problem' in c) return setProblem(c.problem);
    if (isNew) {
      const input = toGoogle({
        ...c.event,
        location: draft.location.trim() || undefined,
        description: draft.description.trim() || undefined,
      });
      return void run(() => client.create(cal, input));
    }
    if (event?.recurringEventId && !scope) return setAsking('change');
    const input = toGoogle({ ...c.event, location: draft.location.trim(), description: draft.description.trim() });
    void run(() => client.update(event!.calendarId, event!.id, scope ?? 'this', input));
  };

  const remove = async (scope?: Scope) => {
    if (!client || !event) return;
    if (event.recurringEventId && !scope) return setAsking('delete');
    let message = `Delete ${event.title}?`;
    if (scope === 'this') message = `Delete this event of ${event.title}?`;
    if (scope === 'all') {
      try {
        const s = await client.series(event.calendarId, event.id);
        message = s.count === null ? `Delete every event of ${s.title}?` : `Delete all ${s.count} events of ${s.title}?`;
      } catch (e) {
        return setProblem(errorText(e));
      }
    }
    confirmDelete(message, () => void run(() => client.remove(event.calendarId, event.id, scope ?? 'this')));
  };

  const pick = (scope: Scope) => {
    const action = asking;
    setAsking(null);
    if (action === 'change') save(scope);
    else void remove(scope);
  };

  const note = fromIcal
    ? 'From an iCal calendar — read only'
    : !canEdit
      ? readOnlyNote(status)
      : noCalendar
        ? 'No calendar to save to.'
        : null;
  const field = (label: string, value: string, key: keyof Draft, extra: object = {}) => (
    <TextField
      accessibilityLabel={label}
      placeholder={label}
      value={value}
      editable={editable}
      onChangeText={(v) => set({ [key]: v })}
      {...extra}
    />
  );

  return (
    <PageScroll title={draft.title} contentContainerStyle={[styles.content, { gap: t.space.md }]}>
      {note && <Text style={[t.type.small, { color: t.onWall2 }]}>{note}</Text>}
      <GlassCard style={{ gap: t.space.sm }}>
        {field('Title', draft.title, 'title')}
        <View style={styles.row}>
          <Text style={{ color: t.ink, flex: 1 }}>All day</Text>
          <Switch accessibilityLabel="All day" value={draft.allDay} disabled={!editable} onValueChange={(allDay) => set({ allDay })} />
        </View>
        <Text style={[t.type.small, { color: t.mute }]}>Starts</Text>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>{field('Starts date', draft.startDate, 'startDate', { placeholder: 'YYYY-MM-DD' })}</View>
          {!draft.allDay && (
            <View style={{ width: 90 }}>
              <TimeField label="Starts time" value={draft.startTime} editable={editable} onChange={(startTime) => set({ startTime })} />
            </View>
          )}
        </View>
        <Text style={[t.type.small, { color: t.mute }]}>Ends</Text>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>{field('Ends date', draft.endDate, 'endDate', { placeholder: 'YYYY-MM-DD' })}</View>
          {!draft.allDay && (
            <View style={{ width: 90 }}>
              <TimeField label="Ends time" value={draft.endTime} editable={editable} onChange={(endTime) => set({ endTime })} />
            </View>
          )}
        </View>
        {calendars.length > 0 && !fromIcal && (
          <>
            <Text style={[t.type.small, { color: t.mute }]}>
              {isNew ? 'Calendar' : 'Calendar (moving to another one is done in Google)'}
            </Text>
            <View style={styles.chips}>
              {calendars.map((c) => (
                <Chip
                  key={c.id}
                  label={c.name}
                  accessibilityLabel={`Calendar ${c.name}`}
                  selected={c.id === cal}
                  onPress={isNew && editable ? () => set({ calendarId: c.id }) : undefined}
                />
              ))}
            </View>
          </>
        )}
        {field('Location', draft.location, 'location')}
        {field('Description', draft.description, 'description', { multiline: true, style: { minHeight: 80, textAlignVertical: 'top' } })}
        <LinksIn text={`${draft.location} ${draft.description}`} />
        {event?.recurringEventId && <Text style={[t.type.small, { color: t.mute }]}>Repeats</Text>}
      </GlassCard>

      {problem && <Text style={{ color: t.danger }}>{problem}</Text>}

      {!fromIcal && (
        <View style={styles.row}>
          <Button label={busy ? 'Saving…' : 'Save'} accessibilityLabel="Save" disabled={!editable || noCalendar} onPress={() => save()} />
          {!isNew && <Button label="Delete" variant="danger" disabled={!editable} onPress={() => void remove()} />}
        </View>
      )}

      <ScopeDialog visible={asking !== null} action={asking ?? 'change'} onPick={pick} onCancel={() => setAsking(null)} />
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
