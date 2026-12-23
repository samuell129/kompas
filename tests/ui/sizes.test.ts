// Text and corner sizes shrink bit by bit (owner, 23 Dec 2026). New code takes a size from the theme
// (t.type, t.radii) or one of KEEP. OLD counts the other sizes still in the code: it may only go down.
const fs = jest.requireActual('fs') as {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string, options: { recursive: true }): string[];
};

const KEEP = { fontSize: [11, 12, 14, 16, 18, 20, 26, 34, 56], borderRadius: [4, 8, 12, 16, 22, 999] };
const OLD = {
  fontSize: { 10: 1, '12.5': 1, 13: 30, 15: 49, '16.5': 1, 17: 12, 19: 3, 22: 6, 24: 4, 28: 1, 30: 1, 40: 1 },
  borderRadius: {
    2: 4,
    3: 11,
    5: 6,
    6: 19,
    7: 7,
    9: 5,
    10: 19,
    11: 6,
    13: 7,
    14: 16,
    15: 3,
    17: 4,
    18: 1,
    20: 7,
    24: 2,
    26: 1,
    28: 2,
    36: 1,
    99: 3,
  },
} as Record<keyof typeof KEEP, Record<string, number>>;

const code = ['src', 'app']
  .flatMap((dir) => fs.readdirSync(dir, { recursive: true }).map((f) => `${dir}/${f}`))
  .filter((f) => /\.tsx?$/.test(f) && !f.endsWith('theme.ts'))
  .map((f) => fs.readFileSync(f, 'utf8'))
  .join('\n');

test.each(['fontSize', 'borderRadius'] as const)('no new %s; when one goes away, lower its number here', (prop) => {
  const found: Record<string, number> = {};
  for (const [, n] of code.matchAll(new RegExp(`\\b${prop}: ([0-9.]+)`, 'g')))
    if (!KEEP[prop].includes(Number(n))) found[n] = (found[n] ?? 0) + 1;
  expect(found).toEqual(OLD[prop]);
});
