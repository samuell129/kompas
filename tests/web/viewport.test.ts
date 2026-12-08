import { readFileSync } from 'fs';
import { join } from 'path';

// iPhone Home Screen app: without viewport-fit=cover iOS reports every safe-area inset as 0, so
// the title slides under the status bar and the tab bar sits on the home indicator.
test('the web page lets the app read the iPhone safe areas', () => {
  const html = readFileSync(join(__dirname, '../../public/index.html'), 'utf8');
  const viewport = html.match(/<meta name="viewport" content="([^"]*)"/)?.[1] ?? '';
  expect(viewport).toContain('viewport-fit=cover');
});
