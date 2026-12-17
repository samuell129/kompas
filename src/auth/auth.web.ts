import { BrowserAuthError, InteractionRequiredAuthError, PublicClientApplication, type AccountInfo } from '@azure/msal-browser';
import { AUTHORITY, CLIENT_ID, DEV_REDIRECT, SCOPES, WEB_REDIRECT } from '../config';
import { Offline } from '../graph/GraphClient';
import { desktopAuth, desktopBridge } from './desktopAuth';
import { Auth, Unauthorized } from './types';

// Inside the Kompas PC app the app signs in (src/auth/desktopAuth.ts), and nothing below runs.
const bridge = desktopBridge();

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
const isNetwork = (e: unknown) => e instanceof TypeError || (e instanceof BrowserAuthError && NETWORK_ERRORS.has(e.errorCode));
/** The sign-in has ended: Microsoft wants the person (or the browser blocked the hidden renewal, e.g. a timeout). */
const hasEnded = (e: unknown) => e instanceof InteractionRequiredAuthError || (e instanceof BrowserAuthError && !isNetwork(e));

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

const msalAuth: Auth = {
  async isSignedIn() {
    return (await account()) !== null;
  },

  async signIn() {
    const a = await account();
    // A remembered account goes straight to it: no account picker.
    await msal.loginRedirect({ scopes: SCOPES, ...(a ? { account: a } : {}) });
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
      // No network while refreshing: sync status 'offline', not 'error'.
      if (isNetwork(e)) throw new Offline((e as Error).message);
      if (hasEnded(e)) {
        // It ended while the app was open (a PC window can stay focused all day): renew now.
        renewNow();
        throw new Unauthorized((e as Error).message);
      }
      throw e;
    }
  },
};

export const auth: Auth = bridge ? desktopAuth(bridge) : msalAuth;

// Microsoft ends a web app's sign-in 24 hours after it began (not configurable), and Safari blocks the
// hidden renewal. So at start, on coming back, and when sync finds it ended, if the sign-in has ended, go to Microsoft once and come straight back:
// while Microsoft still knows the person, no password is asked. At most once per 5 minutes, so a
// sign-in that still fails after the round trip can't loop; it then shows "signed out" as before.
const RENEW_KEY = 'kompas.signInRenewedAt';
const RENEW_GAP_MS = 5 * 60_000;

async function renewIfEnded(a: AccountInfo): Promise<void> {
  try {
    await msal.acquireTokenSilent({ scopes: SCOPES, account: a });
    return;
  } catch (e) {
    if (!hasEnded(e)) return; // offline or other: sync reports it
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  try {
    if (Date.now() - Number(sessionStorage.getItem(RENEW_KEY) ?? 0) < RENEW_GAP_MS) return;
    sessionStorage.setItem(RENEW_KEY, String(Date.now()));
  } catch {
    return; // no session storage: can't guard against a loop, so don't redirect
  }
  await msal.acquireTokenRedirect({ scopes: SCOPES, account: a });
}

const renewNow = () => {
  init()
    .then((a) => (a ? renewIfEnded(a) : undefined))
    .catch(() => undefined);
};

// Call once at app start, before the router can rewrite the URL hash holding the sign-in response.
// The PC window and the iPhone Home Screen app mostly come back from the background rather than
// starting again, so the check also runs when the app returns to the screen or its window is
// clicked into. Returns a function that stops listening.
export function initAuth(): () => void {
  if (bridge) return () => undefined;
  renewNow();
  if (typeof document === 'undefined' || typeof window === 'undefined') return () => undefined;
  const onVis = () => {
    if (document.visibilityState === 'visible') renewNow();
  };
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('focus', renewNow);
  return () => {
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('focus', renewNow);
  };
}
