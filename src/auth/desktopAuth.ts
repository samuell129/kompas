// Inside the Kompas PC app (desktop/, Electron), the web app signs in through the app instead of MSAL:
// the app keeps a desktop sign-in that lasts months, not the web's 24 hours. desktop/preload.js puts
// the bridge on window.kompasDesktop; this turns it into the Auth the rest of the app uses.
import { Offline } from '../graph/GraphClient';
import { Auth, Unauthorized } from './types';

export type BridgeResult<T> = { ok: true; value: T } | { ok: false; kind: 'unauthorized' | 'offline' | 'error'; message: string };

/** `path`: the page of Kompas a click opens. */
export interface PcReminder {
  at: number;
  title: string;
  body: string;
  path: string;
  tag: string;
}

export interface DesktopBridge {
  auth: {
    isSignedIn(): Promise<BridgeResult<boolean>>;
    signIn(): Promise<BridgeResult<void>>;
    signOut(): Promise<BridgeResult<void>>;
    getAccessToken(forceRefresh: boolean): Promise<BridgeResult<string>>;
    getAccountId(): Promise<BridgeResult<string | null>>;
  };
  /** The window, in PC apps from 17 Dec 2026 on: colours Windows' minimize, maximize and close buttons. */
  window?: { setTitleBar(symbolColor: string): void };
  /** Windows notifications, in PC apps from 1.3.0 on. `set` takes the whole list; `test` shows one now. */
  reminders?: {
    set(list: PcReminder[]): void;
    test(one: PcReminder): void;
    onOpen(cb: (path: string) => void): () => void;
  };
  /** The device code to show while signing in. Returns a function that stops listening. */
  onDeviceCode(cb: (userCode: string, verificationUri: string) => void): () => void;
}

/** The PC app's bridge, or null in a browser or the phone app. */
export function desktopBridge(): DesktopBridge | null {
  const w = typeof window !== 'undefined' ? (window as unknown as { kompasDesktop?: DesktopBridge }) : undefined;
  return w?.kompasDesktop?.auth ? w.kompasDesktop : null;
}

async function unwrap<T>(p: Promise<BridgeResult<T>>): Promise<T> {
  const r = await p;
  if (r.ok) return r.value;
  if (r.kind === 'unauthorized') throw new Unauthorized(r.message);
  if (r.kind === 'offline') throw new Offline(r.message);
  throw new Error(r.message);
}

export function desktopAuth(bridge: DesktopBridge): Auth {
  return {
    isSignedIn: () => unwrap(bridge.auth.isSignedIn()),
    async signIn(onDeviceCode) {
      const stop = bridge.onDeviceCode((code, uri) => onDeviceCode?.(code, uri));
      try {
        await unwrap(bridge.auth.signIn());
      } finally {
        stop();
      }
    },
    signOut: () => unwrap(bridge.auth.signOut()),
    getAccessToken: (forceRefresh = false) => unwrap(bridge.auth.getAccessToken(forceRefresh)),
    getAccountId: () => unwrap(bridge.auth.getAccountId()),
  };
}
