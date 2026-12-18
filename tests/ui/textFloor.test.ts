// Phase 6: no text below 11 px (Apple's phone minimum). The one exception is the phone tab bar's
// labels, at Apple's own tab-bar size of 10 px so "Collections" fits.
// The project's types don't include Node, so read the files through jest with a narrow type.
const fs = jest.requireActual('fs') as {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string): string[];
  statSync(path: string): { isDirectory(): boolean };
};
const ALLOWED = new Set(['src/ui/GlassTabBar.tsx:bottomLabel']);

// jest runs from the project root.
const files = (dir: string): string[] =>
  fs.readdirSync(dir).flatMap((name) => {
    const p = `${dir}/${name}`;
    return fs.statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(name) ? [p] : [];
  });

test('no fontSize below 11 outside the tab bar labels', () => {
  const found: string[] = [];
  for (const f of [...files('src'), ...files('app')]) {
    fs.readFileSync(f, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        const m = line.match(/fontSize:\s*(\d+(?:\.\d+)?)/);
        if (!m || Number(m[1]) >= 11) return;
        const key = line.match(/^\s*(\w+):\s*\{/)?.[1];
        if (!ALLOWED.has(`${f}:${key}`)) found.push(`${f}:${i + 1}  ${line.trim()}`);
      });
  }
  expect(found).toEqual([]);
});
