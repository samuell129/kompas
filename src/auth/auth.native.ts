import * as SecureStore from 'expo-secure-store';
import { AUTHORITY, CLIENT_ID, SCOPES } from '../config';
import { Offline } from '../graph/GraphClient';
import { Auth, Unauthorized } from './types';

// Two items, not one: SecureStore warns/fails for values over ~2 KB, and an access token plus a
// refresh token together can exceed that. OLD_KEY is the former single item (migrated on read).
const REFRESH_KEY = 'kompas.auth.refresh';
const ACCESS_KEY = 'kompas.auth.access';
const OLD_KEY = 'kompas.auth';
const ACCOUNT_KEY = 'kompas.auth.account';
const SKEW_MS = 60_000;
const SCOPE = SCOPES.join(' ');
const TOKEN_URL = `${AUTHORITY}/oauth2/v2.0/token`;
const ME_URL = 'https://graph.microsoft.com/v1.0/me?$select=id';
// Refresh errors that mean the stored sign-in can no longer be used: sign in again.
const SIGNED_OUT_ERRORS = new Set(['invalid_grant', 'interaction_required', 'consent_required']);

interface Stored {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

const form = (data: Record<string, string>) => new URLSearchParams(data).toString();
const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// fetch that reports "no network" as the Graph Offline error (sync status 'offline', not 'error').
async function post(url: string, data: Record<string, string>): Promise<Response> {
  try {
    return await fetch(url, { method: 'POST', headers, body: form(data) });
  } catch (e) {
    if (e instanceof TypeError) throw new Offline(e.message);
    throw e;
  }
}

async function write(s: Stored): Promise<void> {
  await SecureStore.setItemAsync(REFRESH_KEY, s.refreshToken);
  await SecureStore.setItemAsync(ACCESS_KEY, JSON.stringify({ accessToken: s.accessToken, expiresAt: s.expiresAt }));
}

async function clear(): Promise<void> {
  await SecureStore.deleteItemAsync(REFRESH_KEY);
  await SecureStore.deleteItemAsync(ACCESS_KEY);
  await SecureStore.deleteItemAsync(OLD_KEY);
  await SecureStore.deleteItemAsync(ACCOUNT_KEY);
}

async function load(): Promise<Stored | null> {
  const old = await SecureStore.getItemAsync(OLD_KEY);
  if (old) {
    const s = JSON.parse(old) as Stored;
    await write(s); // write the new items before deleting the old one
    await SecureStore.deleteItemAsync(OLD_KEY);
    return s;
  }
  const refreshToken = await SecureStore.getItemAsync(REFRESH_KEY);
  if (!refreshToken) return null;
  let access = { accessToken: '', expiresAt: 0 }; // missing/corrupt: refresh on first use
  try {
    const raw = await SecureStore.getItemAsync(ACCESS_KEY);
    if (raw) access = JSON.parse(raw);
  } catch {
    /* keep the default */
  }
  return { refreshToken, accessToken: access.accessToken, expiresAt: access.expiresAt };
}

async function save(t: any, fallbackRefresh?: string): Promise<Stored> {
  const s: Stored = {
    accessToken: t.access_token,
    refreshToken: t.refresh_token ?? fallbackRefresh,
    expiresAt: Date.now() + Number(t.expires_in) * 1000,
  };
  await write(s);
  return s;
}

// The signed-in Microsoft account's id (GET /me), remembered in SecureStore. null on failure.
async function lookUpAccountId(accessToken: string): Promise<string | null> {
  try {
    const res = await fetch(ME_URL, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!res.ok) return null;
    const id = (await res.json())?.id;
    if (typeof id !== 'string' || !id) return null;
    await SecureStore.setItemAsync(ACCOUNT_KEY, id);
    return id;
  } catch {
    return null;
  }
}

let refreshing: Promise<Stored> | null = null;

function refresh(s: Stored): Promise<Stored> {
  refreshing ??= doRefresh(s).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function doRefresh(s: Stored): Promise<Stored> {
  const res = await post(TOKEN_URL, {
    client_id: CLIENT_ID,
    grant_type: 'refresh_token',
    refresh_token: s.refreshToken,
    scope: SCOPE,
  });
  const body = await res.json();
  if (!res.ok) {
    if (SIGNED_OUT_ERRORS.has(body.error)) {
      await clear();
      throw new Unauthorized(`Refresh token rejected: ${body.error}`);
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
    const dcRes = await post(`${AUTHORITY}/oauth2/v2.0/devicecode`, { client_id: CLIENT_ID, scope: SCOPE });
    const dc = await dcRes.json();
    if (!dcRes.ok) throw new Error(`Device code request failed: ${dc.error ?? dcRes.status}`);
    onDeviceCode?.(dc.user_code, dc.verification_uri);

    let intervalMs = (dc.interval ?? 5) * 1000;
    const deadline = Date.now() + (dc.expires_in ?? 900) * 1000;
    while (Date.now() < deadline) {
      await sleep(intervalMs);
      let res: Response;
      try {
        res = await post(TOKEN_URL, {
          client_id: CLIENT_ID,
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
          device_code: dc.device_code,
        });
      } catch (e) {
        if (e instanceof Offline) continue; // network blip while the user signs in: keep polling
        throw e;
      }
      const body = await res.json();
      if (res.ok) {
        await SecureStore.deleteItemAsync(ACCOUNT_KEY);
        const s = await save(body);
        await lookUpAccountId(s.accessToken);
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
    await clear();
  },

  async getAccountId() {
    const known = await SecureStore.getItemAsync(ACCOUNT_KEY);
    if (known) return known;
    try {
      return await lookUpAccountId(await auth.getAccessToken());
    } catch {
      return null; // signed out or offline: no account check this time
    }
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
