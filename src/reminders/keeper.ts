// Keeps the helper's list as it should be: after each sync the whole list is made anew, locked for every device, and
// sent when it differs from the last one that got through.
import type { Task } from '../tasks/task';
import { planReminders, type Reminder, type ReminderSettings } from './plan';
import type { ReminderDevice } from './devices';
import { encryptPush } from './webPush';

export interface LockedReminder {
  at: number;
  to: string;
  body: string;
}

/** What the helper takes. */
const MAX = 300;
/** Sent again after an hour, should another device have sent an older list meanwhile. */
const AGAIN = 3_600_000;

export const pushMessage = (r: Omit<Reminder, 'at'>): string =>
  // Declarative Web Push: iOS can show it even without the service worker.
  JSON.stringify({ web_push: 8030, notification: { title: r.title, body: r.body, navigate: r.url, tag: r.tag } });

export function createKeeper() {
  let sent: { list: string; keys: Set<string>; at: number; devices: number } | null = null;
  const key = (r: Reminder) => JSON.stringify(r);

  return {
    /** Never throws: a list that did not get through is sent at the next sync. */
    async keep(
      send: (items: LockedReminder[]) => Promise<void>,
      tasks: Task[],
      settings: ReminderSettings,
      devices: ReminderDevice[],
      now: Date,
    ): Promise<void> {
      if (!devices.length && !sent?.devices) return;
      const wanted = devices.length ? planReminders(tasks, settings, now).slice(0, Math.floor(MAX / devices.length)) : [];
      const list = JSON.stringify([devices, wanted]);
      if (sent?.list === list && now.getTime() - sent.at < AGAIN) return;
      try {
        const items = await Promise.all(
          wanted.flatMap((r) => devices.map(async (d) => ({ at: r.at, to: d.to, body: await encryptPush(pushMessage(r), d) }))),
        );
        await send(items);
        sent = { list, keys: new Set(wanted.map(key)), at: now.getTime(), devices: devices.length };
      } catch {
        // stays as it was
      }
    },
    /** How many reminders the helper does not have yet; 0 while nothing was sent since Kompas opened. */
    notSet(tasks: Task[], settings: ReminderSettings, now: Date): number {
      if (!sent?.devices) return 0;
      const { keys } = sent;
      return planReminders(tasks, settings, now)
        .slice(0, Math.floor(MAX / sent.devices))
        .filter((r) => !keys.has(key(r))).length;
    },
  };
}

export const keeper = createKeeper();
