// What the published web build says about itself: a Content-Security-Policy, and no source maps with
// the names of folders on the PC that built it.
const { withPolicy } = require('../../scripts/csp');
const workbox = require('../../workbox-config');

const HTML =
  '<!doctype html><html><head>\n<meta charset="utf-8" /><title>x</title></head><body><script src="/kompas/a.js" defer></script></body></html>';

test('only Kompas’s own scripts may run', () => {
  const out: string = withPolicy(HTML);
  const policy = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(out)![1];
  const scripts = /script-src ([^;]+)/.exec(policy)![1];
  expect(scripts).toBe("'self'");
  expect(policy).toContain("base-uri 'self'");
  expect(out.indexOf('Content-Security-Policy')).toBeLessThan(out.indexOf('<title>'));
  expect(withPolicy(out)).toBe(out); // once
});

test('a page with a script written into it is refused, not published broken', () => {
  expect(() => withPolicy(HTML.replace('</body>', '<script>alert(1)</script></body>'))).toThrow(/inline script/);
});

test('no source map of the service worker', () => {
  expect(workbox.sourcemap).toBe(false);
});
