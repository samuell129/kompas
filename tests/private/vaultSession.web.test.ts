// On the web the open key also goes when the page is hidden (another tab, the phone app in the background).
import { lockVault, unlockVault, vaultKey } from '../../src/private/vaultSession';

test('a hidden page locks Private', () => {
  lockVault();
  unlockVault({} as CryptoKey);
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
  document.dispatchEvent(new Event('visibilitychange'));
  expect(vaultKey()).toBeNull();
});
