import { auth, initAuth as initAuthImpl } from './auth'; // Metro picks auth.native.ts or auth.web.ts
import type { Auth } from './types';

export { Unauthorized } from './types';
export type { Auth } from './types';

export function getAuth(): Auth {
  return auth;
}

let initialized = false;
export function initAuth(): void {
  if (initialized) return;
  initialized = true;
  initAuthImpl();
}
