// The phone keeps the running timer in expo-sqlite's kv-store (part of Expo Go), so closing the app
// does not lose it. Here kv-store is a Map that outlives a "restart" (a fresh copy of the modules).
const mockKv = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (k: string) => mockKv.get(k) ?? null,
    setItemSync: (k: string, v: string) => void mockKv.set(k, v),
    removeItemSync: (k: string) => mockKv.delete(k),
  },
}));

type Focus = typeof import('../../src/focus/FocusProvider');
const fresh = (): Focus => {
  let m: Focus | undefined;
  jest.isolateModules(() => {
    m = require('../../src/focus/FocusProvider');
  });
  return m!;
};

test('on the phone a running timer outlives closing the app', () => {
  const { start } = require('../../src/focus/focus') as typeof import('../../src/focus/focus');
  const timer = start('T1', 'Write report', new Date(2026, 11, 8, 9, 0).getTime());
  fresh().focusStorage.save(timer);
  expect(fresh().focusStorage.load()).toEqual(timer); // the app opened again
  fresh().focusStorage.save(null);
  expect(fresh().focusStorage.load()).toBeNull();
});
