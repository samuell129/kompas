// The PC app's top bar (draft C, owner's pick 17 Dec): an empty Kompas-coloured strip that moves the
// window, with Windows' own buttons drawn by the app on the right.
import { act } from 'react';

// react-native-svg does not load in the web test environment; the bar's glyphs don't matter here.
jest.mock('react-native-svg', () => {
  const Stub = () => null;
  return { __esModule: true, default: Stub, Path: Stub, Rect: Stub, Circle: Stub };
});
jest.mock('../../src/sync/syncStatus', () => ({ useSyncStatus: () => ({ status: 'ok', conflicts: 0 }) }));
jest.mock('../../src/fitness/SessionScreen', () => ({ sessionClock: () => ({ text: '', label: '' }) }));
import { createRoot, type Root } from 'react-dom/client';
import { DesktopBar } from '../../src/ui/DesktopBar.web';

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  delete (window as any).kompasDesktop;
});
const bar = () => host.querySelector('[data-testid="desktop-bar"]') as HTMLElement | null;

test('in the PC app, a 32 px strip moves the window and the Windows buttons take the ink colour', async () => {
  const setTitleBar = jest.fn();
  (window as any).kompasDesktop = { auth: {}, onDeviceCode: () => () => undefined, window: { setTitleBar } };
  await act(async () => root.render(<DesktopBar ink="#1d1d1f" />));
  expect(bar()).not.toBeNull(); // the drag style itself is Chromium-only: checked in the PC app
  expect(setTitleBar).toHaveBeenCalledWith('#1d1d1f');
});

test('in a browser, or a PC app from before the bar, there is no strip', async () => {
  await act(async () => root.render(<DesktopBar ink="#1d1d1f" />));
  expect(bar()).toBeNull();
  (window as any).kompasDesktop = { auth: {}, onDeviceCode: () => () => undefined };
  await act(async () => root.render(<DesktopBar ink="#fff" />));
  expect(bar()).toBeNull();
});

// ---------- layout A's tools (owner's pick 17 Dec, docs/mockups/window-bar-tools.png) ----------
import { syncLabel } from '../../src/ui/DesktopBar.web';

test('sync status in the bar: green when synced, red when it needs you, grey otherwise', () => {
  const base = { lastSync: null, message: null, conflicts: 0, syncNow: async () => undefined };
  expect(syncLabel({ ...base, status: 'ok' })).toEqual({ text: 'Synced', tone: 'good' });
  expect(syncLabel({ ...base, status: 'syncing' })).toEqual({ text: 'Syncing…', tone: 'quiet' });
  expect(syncLabel({ ...base, status: 'offline' })).toEqual({ text: 'Offline', tone: 'quiet' });
  expect(syncLabel({ ...base, status: 'idle' })).toEqual({ text: 'Not synced yet', tone: 'quiet' });
  expect(syncLabel({ ...base, status: 'signed-out' })).toEqual({ text: 'Signed out', tone: 'bad' });
  expect(syncLabel({ ...base, status: 'error' })).toEqual({ text: 'Sync error', tone: 'bad' });
  expect(syncLabel({ ...base, status: 'ok', conflicts: 2 })).toEqual({ text: '2 conflicts', tone: 'bad' });
  expect(syncLabel({ ...base, status: 'ok', conflicts: 1 })).toEqual({ text: '1 conflict', tone: 'bad' });
});
