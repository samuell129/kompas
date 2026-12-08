// The project's types don't include Node, so read the file through jest with a narrow type.
const fs = jest.requireActual('fs') as { readFileSync(path: string, encoding: 'utf8'): string };

// iPhone Home Screen app: without viewport-fit=cover iOS reports every safe-area inset as 0, so
// the title slides under the status bar and the tab bar sits on the home indicator.
test('the web page lets the app read the iPhone safe areas', () => {
  const html = fs.readFileSync('public/index.html', 'utf8'); // jest runs from the project root
  const viewport = html.match(/<meta name="viewport" content="([^"]*)"/)?.[1] ?? '';
  expect(viewport).toContain('viewport-fit=cover');
});
