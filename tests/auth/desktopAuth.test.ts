import { desktopAuth, type DesktopBridge } from '../../src/auth/desktopAuth';
import { Unauthorized } from '../../src/auth/types';
import { Offline } from '../../src/graph/GraphClient';

function bridge(over: Partial<DesktopBridge['auth']> = {}): DesktopBridge {
  let listener: ((c: string, u: string) => void) | null = null;
  return {
    auth: {
      isSignedIn: jest.fn(async () => ({ ok: true as const, value: true })),
      signIn: jest.fn(async () => {
        listener?.('ABC123', 'https://microsoft.com/devicelogin');
        return { ok: true as const, value: undefined };
      }),
      signOut: jest.fn(async () => ({ ok: true as const, value: undefined })),
      getAccessToken: jest.fn(async () => ({ ok: true as const, value: 'TOKEN' })),
      getAccountId: jest.fn(async () => ({ ok: true as const, value: 'OID.TID' })),
      ...over,
    },
    onDeviceCode: (cb) => {
      listener = cb;
      return () => (listener = null);
    },
  };
}

test('inside the PC app, sign-in and tokens come from the app', async () => {
  const b = bridge();
  const auth = desktopAuth(b);
  const onCode = jest.fn();
  await auth.signIn(onCode);
  expect(onCode).toHaveBeenCalledWith('ABC123', 'https://microsoft.com/devicelogin');
  expect(await auth.isSignedIn()).toBe(true);
  expect(await auth.getAccessToken(true)).toBe('TOKEN');
  expect(b.auth.getAccessToken).toHaveBeenCalledWith(true);
  expect(await auth.getAccountId()).toBe('OID.TID');
});

test("the app's errors become the errors sync understands", async () => {
  const signedOut = desktopAuth(bridge({ getAccessToken: async () => ({ ok: false, kind: 'unauthorized', message: 'Not signed in' }) }));
  await expect(signedOut.getAccessToken()).rejects.toBeInstanceOf(Unauthorized);
  const offline = desktopAuth(bridge({ getAccessToken: async () => ({ ok: false, kind: 'offline', message: 'fetch failed' }) }));
  await expect(offline.getAccessToken()).rejects.toBeInstanceOf(Offline);
  const declined = desktopAuth(bridge({ signIn: async () => ({ ok: false, kind: 'error', message: 'Sign-in was declined.' }) }));
  await expect(declined.signIn()).rejects.toThrow('Sign-in was declined.');
});
