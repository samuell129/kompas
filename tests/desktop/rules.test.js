// The PC app's rules for every one of its windows: which links open inside, and what a page may ask for.
const { createRules } = require('../../desktop/rules');
const START = 'https://samuell129.github.io/kompas/';
const r = createRules(START);

test('Kompas pages and its own opened files stay inside; links go to the browser; the rest nowhere', () => {
  expect(r.open(`${START}note/1`)).toBe('inside');
  expect(r.open('blob:https://samuell129.github.io/0a1b')).toBe('inside');
  expect(r.open('https://example.com/kompas/')).toBe('browser');
  expect(r.open('https://samuell129.github.io/other/')).toBe('browser');
  expect(r.open('mailto:a@b.cz')).toBe('browser');
  for (const x of ['file:///C:/x', 'javascript:alert(1)', 'blob:https://evil.example/1', 'data:text/html,x', 'ms-settings:', 'nonsense'])
    expect(r.open(x)).toBe('no');
});

test('a page may copy text, show video full screen and keep its storage; camera, microphone, location and the rest are refused', () => {
  for (const x of ['clipboard-sanitized-write', 'fullscreen', 'persistent-storage']) expect(r.permits(x, START)).toBe(true);
  for (const x of ['media', 'geolocation', 'notifications', 'midi', 'hid', 'serial', 'usb', 'display-capture', 'openExternal', 'unknown'])
    expect(r.permits(x, START)).toBe(false);
  expect(r.permits('clipboard-sanitized-write', 'https://example.com/')).toBe(false);
  expect(r.permits('fullscreen', 'https://www.youtube.com/embed/1')).toBe(true); // an exercise's video
});
