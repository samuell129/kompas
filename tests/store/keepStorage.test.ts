import { keepStorage } from '../../src/store/keepStorage';

const nav = globalThis as { navigator?: unknown };
const before = nav.navigator;
const withStorage = (storage: unknown) => Object.defineProperty(globalThis, 'navigator', { value: { storage }, configurable: true });
afterEach(() => Object.defineProperty(globalThis, 'navigator', { value: before, configurable: true }));

test('asks the browser once to keep the data', async () => {
  const persist = jest.fn(async () => true);
  withStorage({ persist, persisted: async () => false });
  await keepStorage();
  expect(persist).toHaveBeenCalledTimes(1);
  withStorage({ persist, persisted: async () => true });
  await keepStorage();
  expect(persist).toHaveBeenCalledTimes(1);
});

test('a browser that can’t, or refuses, changes nothing', async () => {
  withStorage(undefined);
  await expect(keepStorage()).resolves.toBeUndefined();
  withStorage({ persist: async () => Promise.reject(new Error('no')) });
  await expect(keepStorage()).resolves.toBeUndefined();
});
