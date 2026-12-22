// Every page moves the same way (review of 22 Dec, part 3): press looks and dialogs come from one place.
const fs = jest.requireActual('fs') as {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string): string[];
  statSync(path: string): { isDirectory(): boolean };
};
const files = (dir: string): string[] =>
  fs.readdirSync(dir).flatMap((name) => {
    const p = `${dir}/${name}`;
    return fs.statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(name) ? [p] : [];
  });
const all = [...files('src'), ...files('app')].map((p) => ({ p, text: fs.readFileSync(p, 'utf8') }));

test('no page draws its own press: shrink() or rowPress()', () => {
  const own = all.filter(({ text }) => /pressed[^\n]*(opacity:[^\n]*0\.[5-7]|pressScale)/.test(text)).map((x) => x.p);
  expect(own).toEqual(['src/ui/controls.tsx']); // PressScale, the main buttons
});

test('every dialog that fades in also grows a little', () => {
  const plain = all.filter(({ text }) => /animationType="fade"/.test(text) && !/useGrowIn\(\)/.test(text)).map((x) => x.p);
  expect(plain).toEqual(['src/god/worshipParts.tsx']); // the words on the whole screen, not a dialog
});

test('what a shortcut opens is there at once', () => {
  for (const p of ['src/search/SearchSheet.tsx', 'src/ui/ShortcutsSheet.tsx'])
    expect(fs.readFileSync(p, 'utf8')).toMatch(/animationType="none"/);
});

test('with less motion a dropped card does not spring back', () => {
  expect(fs.readFileSync('src/tasks/Board.tsx', 'utf8')).toMatch(/if \(still\) pan\.setValue/);
});

test('the unused animation library is not loaded at start', () => {
  expect(all.filter(({ text }) => /react-native-reanimated/.test(text)).map((x) => x.p)).toEqual([]);
});
