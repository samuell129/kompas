// Make what a captured line reads as, at once (smart capture, option C): an event in the area's calendar,
// or a task. Without the calendar helper an event reading becomes a task planned at that time.
// `undo` takes it back: it deletes the event or removes the task.
import { useCallback } from 'react';
import { newEventCalendarOf, toGoogle } from '../calendar/event';
import { monthsCovering, useCalendarList, useEventsActions } from '../calendar/EventsProvider';
import { useRecords } from '../records/useRecords';
import { useSharedSettings } from '../settings/useSharedSettings';
import { calendarForArea, captureEvent, captureTask, readingLabel, type CaptureReading } from './read';

export interface Made {
  /** "Event made: Sat 19 Dec, 10:00". */
  message: string;
  undo: () => Promise<void>;
}

export function useMakeFromCapture(): {
  /** What a reading would be made as here: 'event' only with the calendar helper. */
  makesAs: (r: CaptureReading) => 'event' | 'task' | null;
  make: (r: CaptureReading) => Promise<Made>;
} {
  const { client, refresh } = useEventsActions();
  const calendars = useCalendarList();
  const settings = useSharedSettings();
  const records = useRecords();

  const makesAs = useCallback(
    (r: CaptureReading) => (r.kind === 'idea' ? null : r.kind === 'event' && client ? 'event' : 'task'),
    [client],
  );

  const make = useCallback(
    async (r: CaptureReading): Promise<Made> => {
      const label = readingLabel(r);
      if (r.kind === 'event' && client) {
        const ev = captureEvent(r);
        // The calendar list loads with the first month shown; the Inbox may not have shown one yet.
        const list = calendars.length ? calendars : await client.calendars();
        const cal = calendarForArea(settings.calendars, r.area, newEventCalendarOf(list, settings.newEventCalendar));
        const created = await client.create(cal, toGoogle(ev));
        const months = monthsCovering(ev.start.slice(0, 10), ev.end.slice(0, 10));
        void refresh(months);
        return {
          message: `Event made: ${label}`,
          undo: async () => {
            await client.remove(cal, created.id, 'this');
            void refresh(months);
          },
        };
      }
      const fields = captureTask(r);
      const id = await records.create('tasks', 'task', fields.title, fields, r.body);
      return { message: `Task made: ${label}`, undo: async () => void (await records.remove(id)) };
    },
    [client, calendars, settings.calendars, settings.newEventCalendar, refresh, records],
  );

  return { makesAs, make };
}
