// The PC app's own Microsoft sign-in, run in Electron's main process.
// The web app's sign-in (MSAL in the browser) ends 24 hours after it began, a limit Microsoft sets for
// web pages. A desktop app signs in with a device code instead, like the phone app
// (src/auth/auth.native.ts), and its refresh token lasts about 90 days and renews with each use.
// Same Azure app as src/config.ts.
const CLIENT_ID = 'ea86d36d-5374-4a0d-90a0-0ad03bd05939';
const AUTHORITY = 'https://login.microsoftonline.com/consumers';
const SCOPE = 'Files.ReadWrite.AppFolder offline_access openid profile';
const TOKEN_URL = `${AUTHORITY}/oauth2/v2.0/token`;
const SKEW_MS = 60_000;
// Refresh errors that mean the stored sign-in can no longer be used: sign in again.
const SIGNED_OUT_ERRORS = new Set(['invalid_grant', 'interaction_required', 'consent_required']);

class AuthError extends Error {
  /** kind: 'unauthorized' (sign in again), 'offline' (no network) or 'error'. */
  constructor(kind, message) {
    super(message);
    this.kind = kind;
  }
}

/** The signed-in account's id, in the same form as the web app's (MSAL homeAccountId: oid.tid). */
function accountIdOf(idToken) {
  try {
    const claims = JSON.parse(Buffer.from(String(idToken).split('.')[1], 'base64url').toString('utf8'));
    return claims.oid && claims.tid ? `${claims.oid}.${claims.tid}` : null;
  } catch {
    return null;
  }
}

/**
 * deps.fetch: fetch. deps.store: { read, write, clear } for the saved sign-in (encrypted on disk by main.js).
 * deps.now and deps.sleep: the clock, so tests can move it.
 */
function createAuth({ fetch, store, now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  async function post(url, data) {
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(data).toString(),
      });
    } catch (e) {
      throw new AuthError('offline', e.message);
    }
    return { ok: res.ok, body: await res.json().catch(() => ({})) };
  }

  async function save(t, previous) {
    const s = {
      accessToken: t.access_token,
      refreshToken: t.refresh_token ?? previous?.refreshToken,
      expiresAt: now() + Number(t.expires_in) * 1000,
      accountId: accountIdOf(t.id_token) ?? previous?.accountId ?? null,
    };
    await store.write(s);
    return s;
  }

  let refreshing = null;
  async function doRefresh(s) {
    const { ok, body } = await post(TOKEN_URL, {
      client_id: CLIENT_ID,
      grant_type: 'refresh_token',
      refresh_token: s.refreshToken,
      scope: SCOPE,
    });
    // Signed out, or signed in again, while Microsoft was answering: that stands, this answer is dropped.
    const current = await store.read();
    if (!current) throw new AuthError('unauthorized', 'Not signed in');
    if (current.refreshToken !== s.refreshToken) return current;
    if (ok) return save(body, s);
    if (SIGNED_OUT_ERRORS.has(body.error)) {
      await store.clear();
      throw new AuthError('unauthorized', `Sign-in ended: ${body.error}`);
    }
    throw new AuthError('error', `Token refresh failed: ${body.error ?? 'unknown'}`);
  }
  const refresh = (s) => {
    refreshing ??= doRefresh(s).finally(() => {
      refreshing = null;
    });
    return refreshing;
  };

  return {
    async isSignedIn() {
      return (await store.read()) !== null;
    },

    async signIn(onCode) {
      const dc = await post(`${AUTHORITY}/oauth2/v2.0/devicecode`, { client_id: CLIENT_ID, scope: SCOPE });
      if (!dc.ok) throw new AuthError('error', `Sign-in could not start: ${dc.body.error ?? 'unknown'}`);
      onCode(dc.body.user_code, dc.body.verification_uri);
      let interval = (dc.body.interval ?? 5) * 1000;
      const deadline = now() + (dc.body.expires_in ?? 900) * 1000;
      while (now() < deadline) {
        await sleep(interval);
        let r;
        try {
          r = await post(TOKEN_URL, {
            client_id: CLIENT_ID,
            grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
            device_code: dc.body.device_code,
          });
        } catch (e) {
          if (e.kind === 'offline') continue; // a network blip while the person signs in: keep waiting
          throw e;
        }
        if (r.ok) {
          await save(r.body);
          return;
        }
        if (r.body.error === 'authorization_pending') continue;
        if (r.body.error === 'slow_down') {
          interval += 5000;
          continue;
        }
        if (r.body.error === 'authorization_declined') throw new AuthError('error', 'Sign-in was declined.');
        if (r.body.error === 'expired_token') break;
        throw new AuthError('error', `Sign-in failed: ${r.body.error ?? 'unknown'}`);
      }
      throw new AuthError('error', 'The code expired. Press Sign in again for a new one.');
    },

    async signOut() {
      await store.clear();
    },

    async getAccountId() {
      return (await store.read())?.accountId ?? null;
    },

    async getAccessToken(forceRefresh = false) {
      let s = await store.read();
      if (!s) throw new AuthError('unauthorized', 'Not signed in');
      if (forceRefresh || s.expiresAt - SKEW_MS <= now()) s = await refresh(s);
      return s.accessToken;
    },
  };
}

module.exports = { createAuth, AuthError };
