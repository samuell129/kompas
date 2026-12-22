// react-native-web ignores hitSlop: only our own Pressable (src/ui/Pressable.web.tsx) makes it work, so a
// file that uses hitSlop with React Native's Pressable would have small tap areas on the phone again.
const fs = jest.requireActual('fs') as {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string, options: { recursive: true }): string[];
};

const files = fs
  .readdirSync('src', { recursive: true })
  .filter((f) => f.endsWith('.tsx') && !/ui[\\/]Pressable/.test(f))
  .map((f) => ({ f, text: fs.readFileSync(`src/${f}`, 'utf8') }))
  .filter((x) => x.text.includes('hitSlop'));

test('every file with a hitSlop uses the Pressable that keeps it', () => {
  expect(files.length).toBeGreaterThan(40);
  const wrong = files.filter((x) => /import \{[^}]*\bPressable\b[^}]*\} from 'react-native'/.test(x.text));
  expect(wrong.map((x) => x.f)).toEqual([]);
});
