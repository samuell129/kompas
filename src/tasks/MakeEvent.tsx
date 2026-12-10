// "Make event" on a task (spec 8.5): copies the task into a Google event once — its title, planned
// time and duration (one hour without one; all day without a time) and its description — into the
// calendar new events go to. The task keeps the event's id; later changes to either stay apart.
import { useState } from 'react';
import { Text, View } from 'react-native';
import { addDays } from '../days/dates';
import { toGoogle, type CalEvent } from '../calendar/event';
import { errorText, newEventCalendarOf, readOnlyNote } from '../calendar/EventScreen';
import { monthsCovering, useCalendarList, useEventsActions, useMonthEvents } from '../calendar/EventsProvider';
import { useSharedSettings } from '../settings/useSharedSettings';
import { Button } from '../ui/controls';
import { useTheme } from '../ui/useTheme';
import { dateOf, timeOf, type Task } from './task';

const DEFAULT_EVENT_MINUTES = 60;
const p2 = (n: number) => String(n).padStart(2, '0');

/** The event a task becomes, or null when it has no planned day. */
export function taskEvent(task: Task): Pick<CalEvent, 'title' | 'start' | 'end' | 'allDay'> | null {
  if (!task.planned) return null;
  const day = dateOf(task.planned);
  const time = timeOf(task.planned);
  if (!time) return { title: task.title, start: day, end: day, allDay: true };
  const total = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) + (task.duration ?? DEFAULT_EVENT_MINUTES);
  const endDay = addDays(day, Math.floor(total / 1440));
  const rest = total % 1440;
  return { title: task.title, start: `${day} ${time}`, end: `${endDay} ${p2(Math.floor(rest / 60))}:${p2(rest % 60)}`, allDay: false };
}

export function MakeEvent({
  task,
  body,
  onMade,
  onOpenEvent,
}: {
  task: Task;
  /** The description as it is in the box now (may not be saved yet); the task's saved body without it. */
  body?: string;
  /** Saves the event's id and calendar on the task. */
  onMade: (calendarId: string, eventId: string) => Promise<void>;
  onOpenEvent?: (calendarId: string, eventId: string) => void;
}) {
  const t = useTheme();
  const day = task.planned ? dateOf(task.planned) : null;
  const { status } = useMonthEvents(day ? monthsCovering(day, day) : []);
  const { client, canEdit, refresh } = useEventsActions();
  const calendars = useCalendarList();
  const settings = useSharedSettings();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // The event made when saving its link on the task failed: pressing again only saves the link.
  const [made, setMade] = useState<{ cal: string; id: string } | null>(null);

  if (task.eventId) {
    return (
      <View style={{ gap: 6 }}>
        <Text style={[t.type.body, { color: t.ink }]}>Event created</Text>
        {task.eventCalendar && onOpenEvent && (
          <Button label="Open event" variant="secondary" onPress={() => onOpenEvent(task.eventCalendar!, task.eventId!)} />
        )}
      </View>
    );
  }
  if (!client) return null; // no helper: no Make event at all

  const event = taskEvent(task);
  const note = !event ? 'Plan a day first' : canEdit ? null : readOnlyNote(status);
  const make = async () => {
    if (!event) return;
    setBusy(true);
    setProblem(null);
    let link = made;
    try {
      if (!link) {
        const cal = newEventCalendarOf(calendars, settings.newEventCalendar);
        const description = (body ?? task.body).trim() || undefined;
        const created = await client.create(cal, toGoogle({ ...event, description }));
        link = { cal, id: created.id };
        setMade(link);
        void refresh(monthsCovering(event.start.slice(0, 10), event.end.slice(0, 10)));
      }
      try {
        await onMade(link.cal, link.id);
      } catch {
        setProblem('Event made, but not linked — try again.');
      }
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 6 }}>
      <Button
        label={busy ? 'Making…' : 'Make event'}
        accessibilityLabel="Make event"
        variant="secondary"
        disabled={!event || !canEdit || busy}
        onPress={() => void make()}
      />
      {note && <Text style={[t.type.small, { color: t.mute }]}>{note}</Text>}
      {problem && <Text style={[t.type.small, { color: t.danger }]}>{problem}</Text>}
    </View>
  );
}
