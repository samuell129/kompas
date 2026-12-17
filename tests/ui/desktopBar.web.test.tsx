// The PC app's top bar (draft C, owner's pick 17 Dec): an empty Kompas-coloured strip that moves the
// window, with Windows' own buttons drawn by the app on the right.
import { act } from 'react';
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
