// Reminders on this device: whether the browser may show messages, and its push subscription. Web only; the message
// itself is locked here (webPush.ts), so the helper never sees its text.
import type { HelperClient } from '../calendar/helperClient';
import { WEB_REDIRECT } from '../config';
import { encryptPush, fromB64u, toB64u, type PushKeys } from './webPush';

export type DeviceState =
  | 'on'
  | 'off'
  | 'blocked'
  | 'home-screen' // Safari on the iPhone: messages only from the Home Screen app
  | 'pc-app' // Electron has no push service
  | 'unsupported';

type Helper = Pick<HelperClient, 'reminders' | 'testReminder'>;

const registration = async () => (await navigator.serviceWorker.getRegistration('/kompas/')) ?? null;
const subscription = async () => (await (await registration())?.pushManager.getSubscription()) ?? null;

export async function deviceState(): Promise<DeviceState> {
  if (typeof window === 'undefined') return 'unsupported';
  if ('kompasDesktop' in window) return 'pc-app';
  const nav = navigator as Navigator & { standalone?: boolean };
  if (/iPhone|iPod/.test(nav.userAgent) && !nav.standalone) return 'home-screen';
  if (!('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in nav)) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && (await subscription()) ? 'on' : 'off';
}

/** Call it straight from a tap: iOS lets a page ask only then, so the question comes before anything else. */
export async function turnOn(helper: Helper): Promise<DeviceState> {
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
  await (await subscription())?.unsubscribe();
  return deviceState();
}

/** Sends this device a message in ten seconds. Gives when the helper last sent one before it, to tell the two apart. */
export async function sendTest(helper: Helper): Promise<number | null> {
  const sub = await subscription();
  if (!sub) throw new Error('Reminders are off on this device');
  const before = (await helper.reminders()).last?.at ?? null;
  const message = {
    web_push: 8030, // Declarative Web Push: iOS can show it even without the service worker
    notification: {
      title: 'Kompas can remind you',
      body: 'This is the test you asked for.',
      navigate: `${WEB_REDIRECT}settings?pane=reminders`,
      tag: 'test',
    },
  };
  await helper.testReminder(sub.endpoint, await encryptPush(JSON.stringify(message), sub.toJSON().keys as unknown as PushKeys));
  return before;
}
