// Type shim: at runtime Metro/Jest resolve './auth' to auth.native.ts or auth.web.ts.
import type { Auth } from './types';
export const auth: Auth;
export function initAuth(): void;
