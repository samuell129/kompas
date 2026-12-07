import {
  BrowserAuthError,
  InteractionRequiredAuthError,
  PublicClientApplication,
  type AccountInfo,
} from '@azure/msal-browser';
import { AUTHORITY, CLIENT_ID, DEV_REDIRECT, SCOPES, WEB_REDIRECT } from '../config';
import { Offline } from '../graph/GraphClient';
import { Auth, Unauthorized } from './types';

const isLocal = typeof window !== 'undefined' && window.location.hostname === 'localhost';

const msal = new PublicClientApplication({
  auth: {
    clientId: CLIENT_ID,
    authority: AUTHORITY,
    redirectUri: isLocal ? DEV_REDIRECT : WEB_REDIRECT,
  },
  cache: { cacheLocation: 'localStorage' },
});

const NETWORK_ERRORS = new Set(['no_network_connectivity', 'post_request_failed', 'get_request_failed']);

let ready: Promise<AccountInfo | null> | null = null;
function init() {
  // Snapshot the sign-in response synchronously: the router may rewrite the URL hash during any await.
  const hash = typeof window !== 'undefined' ? window.location.hash : '';
  ready ??= msal.initialize().then(async () => {
    const result = await msal.handleRedirectPromise(hash ? { hash } : undefined);
    if (result?.account) msal.setActiveAccount(result.account);
    return msal.getActiveAccount() ?? msal.getAllAccounts()[0] ?? null;
  });
  // Don't cache a failed init (e.g. cancelled redirect); allow retry.
  ready.catch(() => {
    ready = null;
  });
  return ready;
}

async function account() {
  const a = await init();
  if (a && !msal.getActiveAccount()) msal.setActiveAccount(a);
  return a;
}

export const auth: Auth = {
  async isSignedIn() {
    return (await account()) !== null;
  },

  async signIn() {
    await init();
    await msal.loginRedirect({ scopes: SCOPES });
  },

  async signOut() {
    const a = await account();
    if (a) await msal.clearCache({ account: a });
    ready = null;
  },

  async getAccountId() {
    return (await account())?.homeAccountId ?? null;
  },

  async getAccessToken(forceRefresh = false) {
    const a = await account();
    if (!a) throw new Unauthorized('Not signed in');
    try {
      const r = await msal.acquireTokenSilent({ scopes: SCOPES, account: a, forceRefresh });
      return r.accessToken;
    } catch (e) {
      if (e instanceof InteractionRequiredAuthError) throw new Unauthorized(e.message);
      // No network while refreshing: sync status 'offline', not 'error'.
      if (e instanceof BrowserAuthError && NETWORK_ERRORS.has(e.errorCode)) throw new Offline(e.message);
      if (e instanceof TypeError) throw new Offline(e.message);
      throw e;
    }
  },
};

// Call once at app start, before the router can rewrite the URL hash holding the sign-in response.
export function initAuth(): void {
  init().catch(() => undefined);
}
