// Reminders on this device: whether the browser may show messages, and its push subscription. Web only; the message
// itself is locked here (webPush.ts), so the helper never sees its text.
import { HelperError, type HelperClient } from '../calendar/helperClient';
import { newUlid } from '../model/note';
import { deviceStorage } from '../ui/deviceStorage';
import { TEST } from './testMessage';
import type { ReminderDevice } from './devices';
import { pushMessage } from './keeper';
import { pcBridge, pcRemindersOn, setPcReminders } from './pcReminders';
import { encryptPush, fromB64u, toB64u, type PushKeys } from './webPush';

export type DeviceState =
  | 'on'
  | 'off'
  | 'blocked'
  | 'home-screen' // Safari on the iPhone: messages only from the Home Screen app
  | 'pc-app' // a PC app older than 1.3.0
  | 'unsupported';

type Helper = Pick<HelperClient, 'reminders' | 'testReminder'>;

const registration = async () => (await navigator.serviceWorker.getRegistration('/kompas/')) ?? null;
const subscription = async () => (await (await registration())?.pushManager.getSubscription()) ?? null;

export async function deviceState(): Promise<DeviceState> {
  if (typeof window === 'undefined') return 'unsupported';
  if ('kompasDesktop' in window) return !pcBridge() ? 'pc-app' : pcRemindersOn() ? 'on' : 'off';
  const nav = navigator as Navigator & { standalone?: boolean };
  if (/iPhone|iPod/.test(nav.userAgent) && !nav.standalone) return 'home-screen';
  if (!('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in nav)) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && (await subscription()) ? 'on' : 'off';
}

/** Call it straight from a tap: iOS lets a page ask only then, so the question comes before anything else. */
export async function turnOn(helper: Helper | null): Promise<DeviceState> {
  if (pcBridge()) {
    setPcReminders(true);
    return 'on';
  }
  if (!helper) throw new HelperError('not-set-up');
  if ((await Notification.requestPermission()) !== 'granted') return deviceState();
  const { key } = await helper.reminders();
  const { pushManager } = await navigator.serviceWorker.ready;
  const old = await pushManager.getSubscription();
  const oldKey = old?.options.applicationServerKey;
  if (old && oldKey && toB64u(new Uint8Array(oldKey)) === key) return 'on';
  await old?.unsubscribe();
  await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64u(key) });
  return 'on';
}

export async function turnOff(): Promise<DeviceState> {
  if (pcBridge()) {
    setPcReminders(false);
    return 'off';
  }
  await (await subscription())?.unsubscribe();
  return deviceState();
}

/** Sends this device a message in ten seconds. Gives when the helper last sent one before it, to tell the two apart. */
export async function sendTest(helper: Helper): Promise<number | null> {
  const sub = await subscription();
  if (!sub) throw new Error('Reminders are off on this device');
  const before = (await helper.reminders()).last?.at ?? null;
  const message = pushMessage(TEST);
  await helper.testReminder(sub.endpoint, await encryptPush(message, sub.toJSON().keys as unknown as PushKeys));
  return before;
}

const ID = 'reminders.device';
/** Devices that take reminders: an app removed and added again leaves its old address behind, so the oldest goes. */
const MOST = 5;

/** Puts this device into the shared list, or takes it out, as it is now. Gives the list to go by. */
export async function keepDevice(
  list: ReminderDevice[],
  save: (change: (now: ReminderDevice[]) => ReminderDevice[]) => Promise<void>,
): Promise<ReminderDevice[]> {
  const sub = (await deviceState()) === 'on' ? await subscription() : null;
  const id = deviceStorage.get(ID);
  const saved = list.find((d) => d.id === id);
  if (!sub) {
    if (!saved) return list;
    const without = (l: ReminderDevice[]) => l.filter((d) => d.id !== id);
    await save(without);
    return without(list);
  }
  const { p256dh, auth } = sub.toJSON().keys as unknown as PushKeys;
  if (saved && saved.to === sub.endpoint && saved.p256dh === p256dh && saved.auth === auth) return list;
  const mine: ReminderDevice = { id: id ?? newUlid(), to: sub.endpoint, p256dh, auth };
  deviceStorage.set(ID, mine.id);
  const withMine = (l: ReminderDevice[]) => [...l.filter((d) => d.id !== mine.id && d.to !== mine.to), mine].slice(-MOST);
  await save(withMine);
  return withMine(list);
}
