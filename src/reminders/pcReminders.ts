// Reminders in the Kompas PC app (desktop/ringer.js). Electron has no push service, so nothing goes over the helper:
// Kompas gives the app the list and the app rings by itself while it runs. On or off is remembered on this PC only.
import { useSyncExternalStore } from 'react';
import { desktopBridge, type PcReminder } from '../auth/desktopAuth';
import { WEB_REDIRECT } from '../config';
import { deviceStorage } from '../ui/deviceStorage';
import type { Reminder } from './plan';

const KEY = 'reminders.pc';
const listeners = new Set<() => void>();

/** The PC app's reminders; null in a browser, on the phone, and in a PC app older than 1.3.0. */
export const pcBridge = () => desktopBridge()?.reminders ?? null;

export const pcRemindersOn = (): boolean => !!pcBridge() && deviceStorage.get(KEY) === 'on';

export function setPcReminders(on: boolean) {
  deviceStorage.set(KEY, on ? 'on' : null);
  listeners.forEach((fn) => fn());
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export const usePcRemindersOn = (): boolean => useSyncExternalStore(subscribe, pcRemindersOn, () => false);

export const pcList = (list: Reminder[]): PcReminder[] =>
  list.map(({ url, ...r }) => ({ ...r, path: `/${url.slice(WEB_REDIRECT.length)}` }));
