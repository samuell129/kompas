// react-native-web ignores hitSlop: only our own Pressable (src/ui/Pressable.web.tsx) makes it work, so a
// file that uses hitSlop with React Native's Pressable would have small tap areas on the phone again.
const fs = jest.requireActual('fs') as {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string, options: { recursive: true }): string[];
};

const screens = ['src', 'app'].flatMap((dir) => fs.readdirSync(dir, { recursive: true }).map((f) => `${dir}/${f}`));
const files = screens
  .filter((f) => f.endsWith('.tsx') && !/ui[\\/]Pressable/.test(f))
  .map((f) => ({ f, text: fs.readFileSync(f, 'utf8') }))
  .filter((x) => x.text.includes('hitSlop'));

test('every file with a hitSlop uses the Pressable that keeps it', () => {
  expect(files.length).toBeGreaterThan(40);
  const wrong = files.filter((x) => /import \{[^}]*\bPressable\b[^}]*\} from 'react-native'/.test(x.text));
  expect(wrong.map((x) => x.f)).toEqual([]);
});

// The same for accessibilityState (ticked, chosen, open): React Native's Pressable drops it on the web.
test('every file that gives a state uses the Pressable that tells it to screen readers', () => {
  const stated = screens
    .filter((f) => f.endsWith('.tsx') && !/ui[\\/]Pressable/.test(f))
    .map((f) => ({ f, text: fs.readFileSync(f, 'utf8') }))
    .filter((x) => x.text.includes('accessibilityState='));
  expect(stated.length).toBeGreaterThan(40);
  const wrong = stated.filter((x) => /import \{[^}]*\bPressable\b[^}]*\} from 'react-native'/.test(x.text));
  expect(wrong.map((x) => x.f)).toEqual([]);
});

// A save that fails must reach the person, not only the console.
test('no screen swallows a failed save', () => {
  const quiet = fs
    .readdirSync('src', { recursive: true })
    .filter((f) => /\.tsx?$/.test(f))
    .flatMap((f) =>
      fs
        .readFileSync(`src/${f}`, 'utf8')
        .split('\n')
        .filter((l) => /catch\(\(\w+\) => console\.warn\([`'](Saving|Deleting|Moving|Changing|Renaming|Creating)/.test(l))
        .map((l) => `${f}: ${l.trim()}`),
    );
  expect(quiet).toEqual([]);
});
