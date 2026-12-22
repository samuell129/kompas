// The open Private key: in memory only, never saved. It goes on Lock now, after AUTO_LOCK_MS without
// use, on reload, and when the page is hidden (on the phone: the app going to the background).
const listeners = new Set<() => void>();
let key: CryptoKey | null = null;
let lastUse = 0;
let timer: ReturnType<typeof setInterval> | null = null;

/** 5 minutes without use (owner, 20 Dec 2026). */
export const AUTO_LOCK_MS = 5 * 60_000;

const tell = () => [...listeners].forEach((l) => l());

export const vaultKey = (): CryptoKey | null => key;

export function onVaultChange(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function lockVault(): void {
  if (timer) clearInterval(timer);
  timer = null;
  if (key === null) return;
  key = null;
  tell();
}

const expired = () => Date.now() - lastUse >= AUTO_LOCK_MS;
const pageHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';

/** Use of the app (a key, a tap): pushes the auto-lock back. After the PC slept, the first one locks:
 *  the timer below did not run meanwhile. */
export function touchVault(): void {
  if (key !== null && expired()) return lockVault();
  lastUse = Date.now();
}

/** Does nothing while the page is hidden (unlocking takes a moment, and the page may be left meanwhile). */
export function unlockVault(k: CryptoKey): void {
  if (pageHidden()) return lockVault();
  key = k;
  lastUse = Date.now();
  if (timer) clearInterval(timer);
  timer = setInterval(() => {
    if (expired()) lockVault();
  }, 15_000);
  tell();
}

// Web: any key or tap counts as use; a hidden page locks at once.
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') lockVault();
  });
  for (const ev of ['keydown', 'pointerdown', 'wheel', 'touchstart'])
    document.addEventListener(ev, touchVault, { passive: true, capture: true });
}
