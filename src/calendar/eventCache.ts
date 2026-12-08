// The events this device last loaded, per month ('YYYY-MM'), so the calendar shows them offline
// (spec section 6). Kept on this device only (localStorage on web, memory elsewhere), never in OneDrive.
import { Platform } from 'react-native';
import type { CalEvent } from './event';
import type { HelperCalendar } from './helperClient';

const PREFIX = 'kompas.events.';
const CALENDARS = 'kompas.calendars';
const memory = new Map<string, string>();

const onWeb = () => Platform.OS === 'web' && typeof localStorage !== 'undefined';

function get(key: string): string | null {
  return onWeb() ? localStorage.getItem(key) : (memory.get(key) ?? null);
}
function set(key: string, value: string) {
  if (!onWeb()) return void memory.set(key, value);
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage full: the calendar still works, it just will not show these events offline.
  }
}
function parse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export const readMonth = (month: string) => parse<{ at: number; events: CalEvent[] }>(get(PREFIX + month));
export const writeMonth = (month: string, events: CalEvent[], at: number) => set(PREFIX + month, JSON.stringify({ at, events }));

export const readCalendars = () => parse<HelperCalendar[]>(get(CALENDARS));
export const writeCalendars = (list: HelperCalendar[]) => set(CALENDARS, JSON.stringify(list));

/** For tests: forget everything cached. */
export function clearEventCache() {
  memory.clear();
  if (!onWeb()) return;
  for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX) || key === CALENDARS) localStorage.removeItem(key);
}
