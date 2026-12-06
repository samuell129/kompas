import * as SecureStore from 'expo-secure-store';
import { AUTHORITY, CLIENT_ID, SCOPES } from '../config';
import { Auth, Unauthorized } from './types';

const KEY = 'kompas.auth';
const SKEW_MS = 60_000;
const SCOPE = SCOPES.join(' ');
const TOKEN_URL = `${AUTHORITY}/oauth2/v2.0/token`;

interface Stored {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

const form = (data: Record<string, string>) => new URLSearchParams(data).toString();
const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function load(): Promise<Stored | null> {
  const raw = await SecureStore.getItemAsync(KEY);
  return raw ? (JSON.parse(raw) as Stored) : null;
}

async function save(t: any, fallbackRefresh?: string): Promise<Stored> {
  const s: Stored = {
    accessToken: t.access_token,
    refreshToken: t.refresh_token ?? fallbackRefresh,
    expiresAt: Date.now() + Number(t.expires_in) * 1000,
  };
  await SecureStore.setItemAsync(KEY, JSON.stringify(s));
  return s;
}

let refreshing: Promise<Stored> | null = null;

function refresh(s: Stored): Promise<Stored> {
  refreshing ??= doRefresh(s).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function doRefresh(s: Stored): Promise<Stored> {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers,
    body: form({
      client_id: CLIENT_ID,
      grant_type: 'refresh_token',
      refresh_token: s.refreshToken,
      scope: SCOPE,
    }),
  });
  const body = await res.json();
  if (!res.ok) {
    if (body.error === 'invalid_grant') {
      await SecureStore.deleteItemAsync(KEY);
      throw new Unauthorized('Refresh token rejected');
    }
    throw new Error(`Token refresh failed: ${body.error ?? res.status}`);
  }
  return save(body, s.refreshToken);
}

export const auth: Auth = {
  async isSignedIn() {
    return (await load()) !== null;
  },

  async signIn(onDeviceCode) {
    const dcRes = await fetch(`${AUTHORITY}/oauth2/v2.0/devicecode`, {
      method: 'POST',
      headers,
      body: form({ client_id: CLIENT_ID, scope: SCOPE }),
    });
    const dc = await dcRes.json();
    if (!dcRes.ok) throw new Error(`Device code request failed: ${dc.error ?? dcRes.status}`);
    onDeviceCode?.(dc.user_code, dc.verification_uri);

    let intervalMs = (dc.interval ?? 5) * 1000;
    const deadline = Date.now() + (dc.expires_in ?? 900) * 1000;
    while (Date.now() < deadline) {
      await sleep(intervalMs);
      const res = await fetch(TOKEN_URL, {
        method: 'POST',
        headers,
        body: form({
          client_id: CLIENT_ID,
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
          device_code: dc.device_code,
        }),
      });
      const body = await res.json();
      if (res.ok) {
        await save(body);
        return;
      }
      if (body.error === 'authorization_pending') continue;
      if (body.error === 'slow_down') {
        intervalMs += 5000;
        continue;
      }
      throw new Error(`Sign-in failed: ${body.error ?? res.status}`);
    }
    throw new Error('Sign-in timed out');
  },

  async signOut() {
    await SecureStore.deleteItemAsync(KEY);
  },

  async getAccessToken(forceRefresh = false) {
    let s = await load();
    if (!s) throw new Unauthorized('Not signed in');
    if (forceRefresh || s.expiresAt - SKEW_MS <= Date.now()) s = await refresh(s);
    return s.accessToken;
  },
};

// Web only needs an early init (handleRedirectPromise); nothing to do on native.
export function initAuth(): void {}
