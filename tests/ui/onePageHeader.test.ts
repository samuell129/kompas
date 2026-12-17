// Phase 2 (owner's pick A, 17 Dec): every page's big title comes from PageHeader, so the headers
// can't drift apart again (and the ⋮ menu can't cover a page's own button).
// The project's types don't include Node, so read the files through jest with a narrow type.
const fs = jest.requireActual('fs') as {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string): string[];
  statSync(path: string): { isDirectory(): boolean };
};
const join = (...parts: string[]) => parts.join('/');
/** The only other places a large title may be drawn, and why. */
const ALLOWED: Record<string, string> = {
  'src/ui/PageHeader.tsx': 'the header itself',
  'src/ui/TabScreen.tsx': 'plain title of a tab page with no facts or action (Notes, Settings…)',
  'src/ui/PcFrame.tsx': 'title strip of a detail page (a task, a book)',
  'src/home/HomeHeader.tsx': "Home's greeting and clock (owner's design)",
  'src/notes/NoteEditor.tsx': "a note's own # heading style, not a page title",
  'src/ui/theme.ts': 'defines the style',
};

// jest runs from the project root.
function files(dir: string): string[] {
  return fs.readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (fs.statSync(p).isDirectory()) return files(p);
    return /\.tsx?$/.test(name) ? [p] : [];
  });
}

test('no page draws its own large title: they all use PageHeader', () => {
  const offenders = [...files('src'), ...files('app')].filter((p) => !ALLOWED[p] && fs.readFileSync(p, 'utf8').includes('type.largeTitle'));
  expect(offenders).toEqual([]);
});
