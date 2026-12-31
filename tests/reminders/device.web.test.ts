import { deviceState, sendTest, turnOff, turnOn } from '../../src/reminders/device';
import { fromB64u, toB64u } from '../../src/reminders/webPush';

// jsdom has none of these.
declare const require: (m: string) => any;
Object.assign(globalThis, { TextEncoder: require('util').TextEncoder, TextDecoder: require('util').TextDecoder });
Object.defineProperty(globalThis, 'crypto', { value: require('crypto').webcrypto, configurable: true });

const KEY = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
const UA = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';

function browser(o: { permission?: string; answer?: string; key?: string; worker?: boolean; ua?: string; standalone?: boolean } = {}) {
  const made = (key: string) => ({
    endpoint: 'https://web.push.apple.com/' + key.slice(0, 4),
    options: { applicationServerKey: fromB64u(key).buffer },
    toJSON: () => ({ keys: { p256dh: UA, auth: 'BTBZMqHH6r4Tts7J_aSIgg' } }),
    unsubscribe: jest.fn(async () => {
      sub = null;
      return true;
    }),
  });
  let sub: ReturnType<typeof made> | null = o.key ? made(o.key) : null;
  const subscribe = jest.fn(async (opts: { applicationServerKey: Uint8Array }) => (sub = made(toB64u(opts.applicationServerKey))));
  const N: { permission: string; requestPermission: jest.Mock<Promise<string>> } = {
    permission: o.permission ?? 'default',
    requestPermission: jest.fn(async () => (N.permission = o.answer ?? 'granted')),
  };
  const reg = { pushManager: { getSubscription: async () => sub, subscribe } };
  Object.assign(window, { Notification: N, PushManager: class {} });
  const def = (k: string, value: unknown) => Object.defineProperty(window.navigator, k, { value, configurable: true });
  def('serviceWorker', { getRegistration: async () => (o.worker === false ? undefined : reg), ready: Promise.resolve(reg) });
  def('userAgent', o.ua ?? 'Mozilla/5.0 (Windows NT 10.0) Chrome/140');
  def('standalone', o.standalone);
  return { N, subscribe, sub: () => sub };
}
const helper = (last: { at: number; status: number } | null = null) => ({
  reminders: jest.fn(async () => ({ key: KEY, last, waiting: 0 })),
  testReminder: jest.fn(async (_to: string, _body: string) => undefined),
});
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) Safari';

afterEach(() => {
  for (const k of ['Notification', 'PushManager', 'kompasDesktop']) delete (window as unknown as Record<string, unknown>)[k];
});

test('what this device can do', async () => {
  expect(await deviceState()).toBe('unsupported');
  browser();
  expect(await deviceState()).toBe('off');
  browser({ permission: 'denied' });
  expect(await deviceState()).toBe('blocked');
  browser({ permission: 'granted', key: KEY });
  expect(await deviceState()).toBe('on');
  browser({ permission: 'granted' }); // allowed once, turned off since
  expect(await deviceState()).toBe('off');
  browser({ worker: false }); // the first visit, before Kompas is saved for offline use
  expect(await deviceState()).toBe('off');
});

test('Safari on the iPhone needs the Home Screen first; the PC app has no push', async () => {
  browser({ ua: IPHONE });
  expect(await deviceState()).toBe('home-screen');
  browser({ ua: IPHONE, standalone: true });
  expect(await deviceState()).toBe('off');
  (window as unknown as { kompasDesktop: object }).kompasDesktop = {};
  expect(await deviceState()).toBe('pc-app');
});

test('turning on asks first, then subscribes with the helper’s key', async () => {
  const b = browser();
  const h = helper();
  const going = turnOn(h);
  // iOS allows the question only straight from the tap, so nothing may come before it.
  expect(b.N.requestPermission).toHaveBeenCalledTimes(1);
  expect(h.reminders).not.toHaveBeenCalled();
  expect(await going).toBe('on');
  expect(b.subscribe.mock.calls[0][0]).toMatchObject({ userVisibleOnly: true });
  expect(toB64u(b.subscribe.mock.calls[0][0].applicationServerKey)).toBe(KEY);
});

test('a no leaves it off and asks the helper nothing', async () => {
  const b = browser({ answer: 'denied' });
  const h = helper();
  expect(await turnOn(h)).toBe('blocked');
  expect(h.reminders).not.toHaveBeenCalled();
  expect(b.subscribe).not.toHaveBeenCalled();
});

test('a subscription made with another key is made again', async () => {
  const b = browser({ permission: 'granted', key: UA });
  expect(await turnOn(helper())).toBe('on');
  expect(b.subscribe).toHaveBeenCalledTimes(1);
  expect(b.sub()!.endpoint).toContain(KEY.slice(0, 4));
});

test('the test message goes to this device, locked, and says how the last one went', async () => {
  browser({ permission: 'granted', key: KEY });
  const h = helper({ at: 5, status: 201 });
  expect(await sendTest(h)).toBe(5);
  const [to, body] = h.testReminder.mock.calls[0];
  expect(to).toContain('https://web.push.apple.com/');
  expect(body).toMatch(/^[\w-]{100,}$/);
  expect(atob(body.replace(/-/g, '+').replace(/_/g, '/'))).not.toContain('Kompas');
});

test('turning off ends the subscription', async () => {
  const b = browser({ permission: 'granted', key: KEY });
  expect(await turnOff()).toBe('off');
  expect(b.sub()).toBeNull();
});
