/** @jest-environment node */
declare const require: (m: string) => any;
declare const __dirname: string;
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '../..');

function worker(windows: object[] = []) {
  const on: Record<string, (e: unknown) => void> = {};
  const showNotification = jest.fn(async () => undefined);
  const openWindow = jest.fn(async () => undefined);
  const self = {
    addEventListener: (n: string, f: (e: unknown) => void) => (on[n] = f),
    registration: { showNotification },
    clients: { matchAll: async () => windows, openWindow },
    location: { origin: 'https://samuell129.github.io' },
  };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'public/push-sw.js'), 'utf8'), { self, URL });
  const fire = async (name: string, e: object) => {
    let wait: Promise<unknown> = Promise.resolve();
    on[name]({ ...e, waitUntil: (p: Promise<unknown>) => (wait = p) });
    await wait;
  };
  return { fire, showNotification, openWindow };
}
const message = (n: object) => ({ data: { json: () => ({ web_push: 8030, notification: n }) } });
const click = (url?: string) => ({ notification: { close: jest.fn(), data: { url } } });
const HERE = 'https://samuell129.github.io/kompas/settings?pane=reminders';

test('the build puts it into the service worker', () => {
  expect(require('../../workbox-config').importScripts).toEqual(['/kompas/push-sw.js']);
});

test('a message is shown with its title and text', async () => {
  const w = worker();
  await w.fire('push', message({ title: 'Zavolat', body: 'Due 14:00', navigate: HERE, tag: 't1' }));
  expect(w.showNotification).toHaveBeenCalledWith(
    'Zavolat',
    expect.objectContaining({ body: 'Due 14:00', tag: 't1', data: { url: HERE } }),
  );
});

test('a message that cannot be read still shows something: iOS stops them after a silent one', async () => {
  const w = worker();
  await w.fire('push', { data: null });
  await w.fire('push', {
    data: {
      json: () => {
        throw new Error('not json');
      },
    },
  });
  expect(w.showNotification).toHaveBeenCalledTimes(2);
  expect(w.showNotification).toHaveBeenLastCalledWith('Kompas', expect.anything());
});

test('a tap opens the page in the Kompas already open, without loading it again', async () => {
  const client = { focus: jest.fn(async () => undefined), postMessage: jest.fn() };
  const w = worker([client]);
  await w.fire('notificationclick', click(HERE));
  expect(client.focus).toHaveBeenCalled();
  expect(client.postMessage).toHaveBeenCalledWith({ kompasOpen: '/settings?pane=reminders' });
  expect(w.openWindow).not.toHaveBeenCalled();
});

test('a tap with Kompas closed opens it there; another site is never opened', async () => {
  const w = worker();
  await w.fire('notificationclick', click(HERE));
  expect(w.openWindow).toHaveBeenLastCalledWith(HERE);
  for (const bad of ['https://evil.example/x', 'https://samuell129.github.io/other/', undefined]) {
    await w.fire('notificationclick', click(bad));
    expect(w.openWindow).toHaveBeenLastCalledWith('https://samuell129.github.io/kompas/');
  }
});
