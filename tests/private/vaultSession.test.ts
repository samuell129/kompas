// The open Private key lives only in memory: it goes on Lock now, after 5 minutes without use, and
// when the page is hidden (the phone app going to the background).
import { AUTO_LOCK_MS, lockVault, onVaultChange, touchVault, unlockVault, vaultKey } from '../../src/private/vaultSession';

const KEY = {} as CryptoKey;

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 20, 9, 0) });
  lockVault();
});
afterEach(() => jest.useRealTimers());

test('unlock keeps the key; Lock now drops it and tells listeners', () => {
  const seen: (CryptoKey | null)[] = [];
  const off = onVaultChange(() => seen.push(vaultKey()));
  unlockVault(KEY);
  expect(vaultKey()).toBe(KEY);
  lockVault();
  expect(vaultKey()).toBeNull();
  expect(seen).toEqual([KEY, null]);
  off();
});

test('locks itself after 5 minutes without use; use pushes it back', () => {
  expect(AUTO_LOCK_MS).toBe(5 * 60_000);
  unlockVault(KEY);
  jest.advanceTimersByTime(4 * 60_000);
  touchVault();
  jest.advanceTimersByTime(4 * 60_000);
  expect(vaultKey()).toBe(KEY);
  jest.advanceTimersByTime(90_000);
  expect(vaultKey()).toBeNull();
});

test('a key pressed right after the PC slept locks instead of counting as use', () => {
  unlockVault(KEY);
  jest.setSystemTime(Date.now() + AUTO_LOCK_MS + 1000); // the timer did not run while it slept
  touchVault();
  expect(vaultKey()).toBeNull();
});
