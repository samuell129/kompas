// The web sign-in: Microsoft ends a web app's sign-in after 24 hours (not configurable), and Safari
// blocks the hidden renewal. Kompas then goes to Microsoft once and straight back, instead of
// showing "signed out".

const account = { homeAccountId: 'acc-1', username: 'me@example.com' };

let mockMsal: Record<string, jest.Mock>;

jest.mock('@azure/msal-browser', () => {
  class InteractionRequiredAuthError extends Error {}
  class BrowserAuthError extends Error {
    errorCode: string;
    constructor(code: string) {
      super(code);
      this.errorCode = code;
    }
  }
  return {
    InteractionRequiredAuthError,
    BrowserAuthError,
    PublicClientApplication: jest.fn().mockImplementation(() => mockMsal),
  };
});

function setup(opts: { account?: typeof account | null; silent?: 'ok' | 'expired' | 'blocked' | 'offline' } = {}) {
  const { InteractionRequiredAuthError, BrowserAuthError } = jest.requireMock('@azure/msal-browser');
  const a = opts.account === undefined ? account : opts.account;
  mockMsal = {
    initialize: jest.fn().mockResolvedValue(undefined),
    handleRedirectPromise: jest.fn().mockResolvedValue(null),
    getActiveAccount: jest.fn().mockReturnValue(a),
    getAllAccounts: jest.fn().mockReturnValue(a ? [a] : []),
    setActiveAccount: jest.fn(),
    acquireTokenSilent: jest.fn().mockImplementation(async () => {
      if (opts.silent === 'expired') throw new InteractionRequiredAuthError('interaction_required');
      if (opts.silent === 'blocked') throw new BrowserAuthError('monitor_window_timeout');
      if (opts.silent === 'offline') throw new BrowserAuthError('no_network_connectivity');
      return { accessToken: 'token' };
    }),
    acquireTokenRedirect: jest.fn().mockResolvedValue(undefined),
    loginRedirect: jest.fn().mockResolvedValue(undefined),
    clearCache: jest.fn().mockResolvedValue(undefined),
  };
  let mod!: typeof import('../../src/auth/auth.web');
  jest.isolateModules(() => {
    mod = require('../../src/auth/auth.web');
  });
  return mod;
}

const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};

let stops: (() => void)[] = [];
afterEach(() => {
  stops.forEach((stop) => stop());
  stops = [];
});
const start = (mod: ReturnType<typeof setup>) => stops.push(mod.initAuth());
const setVisible = (v: boolean) =>
  Object.defineProperty(document, 'visibilityState', { value: v ? 'visible' : 'hidden', configurable: true });

beforeEach(() => {
  setVisible(true);
  sessionStorage.clear();
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
});

test('an ended sign-in goes to Microsoft once at start, for the same account', async () => {
  start(setup({ silent: 'expired' }));
  await flush();
  expect(mockMsal.acquireTokenRedirect).toHaveBeenCalledTimes(1);
  expect(mockMsal.acquireTokenRedirect).toHaveBeenCalledWith(expect.objectContaining({ account }));
});

test('coming back still without a token does not go round again', async () => {
  start(setup({ silent: 'expired' }));
  await flush();
  start(setup({ silent: 'expired' })); // the page loaded again after the redirect
  await flush();
  expect(mockMsal.acquireTokenRedirect).not.toHaveBeenCalled();
});

test('a sign-in that still works stays put', async () => {
  start(setup({ silent: 'ok' }));
  await flush();
  expect(mockMsal.acquireTokenRedirect).not.toHaveBeenCalled();
});

test('nobody signed in: no redirect', async () => {
  start(setup({ account: null, silent: 'expired' }));
  await flush();
  expect(mockMsal.acquireTokenRedirect).not.toHaveBeenCalled();
});

test('offline: no redirect', async () => {
  Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
  start(setup({ silent: 'expired' }));
  await flush();
  expect(mockMsal.acquireTokenRedirect).not.toHaveBeenCalled();
});

test('Sign in with a remembered account skips the account picker', async () => {
  const { auth } = setup({ silent: 'expired' });
  await auth.signIn();
  expect(mockMsal.loginRedirect).toHaveBeenCalledWith(expect.objectContaining({ account }));
});

// The PC window and the iPhone Home Screen app mostly come back from the background instead of
// starting again, so the renewal also runs when the app returns to the screen.
const later = () => {
  const now = Date.now() + 6 * 60_000; // past the 5-minute guard
  jest.spyOn(Date, 'now').mockReturnValue(now);
};
afterEach(() => jest.restoreAllMocks());

test('an app that comes back after its sign-in ended goes to Microsoft', async () => {
  const mod = setup({ silent: 'ok' });
  start(mod);
  await flush();
  const { InteractionRequiredAuthError } = jest.requireMock('@azure/msal-browser');
  mockMsal.acquireTokenSilent.mockRejectedValue(new InteractionRequiredAuthError('interaction_required'));
  setVisible(false);
  document.dispatchEvent(new Event('visibilitychange'));
  setVisible(true);
  document.dispatchEvent(new Event('visibilitychange'));
  await flush();
  expect(mockMsal.acquireTokenRedirect).toHaveBeenCalledTimes(1);
});

test('a PC window that never hid renews when clicked into', async () => {
  start(setup({ silent: 'ok' }));
  await flush();
  const { InteractionRequiredAuthError } = jest.requireMock('@azure/msal-browser');
  mockMsal.acquireTokenSilent.mockRejectedValue(new InteractionRequiredAuthError('interaction_required'));
  window.dispatchEvent(new Event('focus'));
  await flush();
  expect(mockMsal.acquireTokenRedirect).toHaveBeenCalledTimes(1);
});

test('coming back with a working sign-in stays put', async () => {
  start(setup({ silent: 'ok' }));
  await flush();
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new Event('focus'));
  await flush();
  expect(mockMsal.acquireTokenRedirect).not.toHaveBeenCalled();
});

test('coming back still without a token after a round trip does not go round again', async () => {
  start(setup({ silent: 'expired' }));
  await flush();
  expect(mockMsal.acquireTokenRedirect).toHaveBeenCalledTimes(1);
  window.dispatchEvent(new Event('focus'));
  await flush();
  expect(mockMsal.acquireTokenRedirect).toHaveBeenCalledTimes(1);
  later();
  window.dispatchEvent(new Event('focus'));
  await flush();
  expect(mockMsal.acquireTokenRedirect).toHaveBeenCalledTimes(2);
});

test('a hidden renewal the browser blocks (a timeout) also goes to Microsoft', async () => {
  start(setup({ silent: 'blocked' }));
  await flush();
  expect(mockMsal.acquireTokenRedirect).toHaveBeenCalledTimes(1);
});

test('no network is not an ended sign-in: no trip to Microsoft', async () => {
  start(setup({ silent: 'offline' }));
  await flush();
  expect(mockMsal.acquireTokenRedirect).not.toHaveBeenCalled();
});

test('a sign-in that ends while the window stays open goes to Microsoft when sync next asks for a token', async () => {
  const mod = setup({ silent: 'ok' });
  start(mod);
  await flush();
  expect(mockMsal.acquireTokenRedirect).not.toHaveBeenCalled();
  // 24 hours later, no focus or visibility event: sync asks for a token and Microsoft refuses.
  const { InteractionRequiredAuthError } = jest.requireMock('@azure/msal-browser');
  mockMsal.acquireTokenSilent.mockRejectedValue(new InteractionRequiredAuthError('interaction_required'));
  await expect(mod.auth.getAccessToken()).rejects.toThrow();
  await flush();
  expect(mockMsal.acquireTokenRedirect).toHaveBeenCalledTimes(1);
});

test('a blocked hidden renewal during sync reads as signed out, not a sync error', async () => {
  const mod = setup({ silent: 'blocked' });
  sessionStorage.setItem('kompas.signInRenewedAt', String(Date.now())); // already tried just now
  await expect(mod.auth.getAccessToken()).rejects.toMatchObject({ name: 'Unauthorized' });
});

test('inside the PC app the web sign-in is not used: no MSAL renewals, tokens come from the app', async () => {
  (window as any).kompasDesktop = {
    auth: { getAccessToken: jest.fn(async () => ({ ok: true, value: 'desktop-token' })) },
    onDeviceCode: () => () => undefined,
  };
  try {
    const mod = setup({ silent: 'expired' });
    start(mod);
    await flush();
    expect(mockMsal.acquireTokenRedirect).not.toHaveBeenCalled();
    expect(mockMsal.initialize).not.toHaveBeenCalled();
    expect(await mod.auth.getAccessToken()).toBe('desktop-token');
  } finally {
    delete (window as any).kompasDesktop;
  }
});
