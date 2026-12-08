import { webAppInsets } from '../../src/ui/webAppInsets';

// iPhone 17 Home Screen app hit by WebKit bug 301994: env() insets are 0, the system draws a 62 pt
// status-bar strip above the page (innerHeight 812 of screen 874), the page runs to the screen bottom.
const iphoneApp = { ios: true, standalone: true, screenHeight: 874, innerHeight: 812, envTop: 0, envBottom: 0 };

test('installed iPhone app with zero insets: room for the home indicator and below the status-bar frost', () => {
  expect(webAppInsets(iphoneApp)).toEqual({ top: 20, bottom: 34 });
});

test('when iOS reports the insets, nothing is added', () => {
  expect(webAppInsets({ ...iphoneApp, envTop: 62, envBottom: 34, innerHeight: 874 })).toEqual({ top: 0, bottom: 0 });
});

test('Safari tab and the PC: nothing is added', () => {
  expect(webAppInsets({ ...iphoneApp, standalone: false })).toEqual({ top: 0, bottom: 0 });
  expect(webAppInsets({ ...iphoneApp, ios: false })).toEqual({ top: 0, bottom: 0 });
});

test('an iPhone with a Home button (screen 667) has no home indicator', () => {
  expect(webAppInsets({ ...iphoneApp, screenHeight: 667, innerHeight: 647 }).bottom).toBe(0);
});
