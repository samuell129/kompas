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

function setup(opts: { account?: typeof account | null; silent?: 'ok' | 'expired' } = {}) {
  const { InteractionRequiredAuthError } = jest.requireMock('@azure/msal-browser');
  const a = opts.account === undefined ? account : opts.account;
  mockMsal = {
    initialize: jest.fn().mockResolvedValue(undefined),
    handleRedirectPromise: jest.fn().mockResolvedValue(null),
    getActiveAccount: jest.fn().mockReturnValue(a),
    getAllAccounts: jest.fn().mockReturnValue(a ? [a] : []),
    setActiveAccount: jest.fn(),
    acquireTokenSilent: jest.fn().mockImplementation(async () => {
      if (opts.silent === 'expired') throw new InteractionRequiredAuthError('interaction_required');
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

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  Object.defineProperty(window, 'location', { value: { hostname: 'samuell129.github.io', hash: '' }, configurable: true });
  sessionStorage.clear();
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
});

test('an ended sign-in goes to Microsoft once at start, for the same account', async () => {
  const { initAuth } = setup({ silent: 'expired' });
  initAuth();
  await flush();
  expect(mockMsal.acquireTokenRedirect).toHaveBeenCalledTimes(1);
  expect(mockMsal.acquireTokenRedirect).toHaveBeenCalledWith(expect.objectContaining({ account }));
});

test('coming back still without a token does not go round again', async () => {
  setup({ silent: 'expired' }).initAuth();
  await flush();
  const { initAuth } = setup({ silent: 'expired' }); // the page loaded again after the redirect
  initAuth();
  await flush();
  expect(mockMsal.acquireTokenRedirect).not.toHaveBeenCalled();
});

test('a sign-in that still works stays put', async () => {
  setup({ silent: 'ok' }).initAuth();
  await flush();
  expect(mockMsal.acquireTokenRedirect).not.toHaveBeenCalled();
});

test('nobody signed in: no redirect', async () => {
  setup({ account: null, silent: 'expired' }).initAuth();
  await flush();
  expect(mockMsal.acquireTokenRedirect).not.toHaveBeenCalled();
});

test('offline: no redirect', async () => {
  Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
  setup({ silent: 'expired' }).initAuth();
  await flush();
  expect(mockMsal.acquireTokenRedirect).not.toHaveBeenCalled();
});

test('Sign in with a remembered account skips the account picker', async () => {
  const { auth } = setup({ silent: 'expired' });
  await auth.signIn();
  expect(mockMsal.loginRedirect).toHaveBeenCalledWith(expect.objectContaining({ account }));
});
