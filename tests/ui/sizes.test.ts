// Text and corner sizes shrink bit by bit (owner, 23 Dec 2026). New code takes a size from the theme
// (t.type, t.radii) or one of KEEP. OLD counts the other sizes still in the code: it may only go down.
const fs = jest.requireActual('fs') as {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string, options: { recursive: true }): string[];
};

const KEEP = { fontSize: [11, 12, 14, 16, 18, 20, 26, 34, 56], borderRadius: [4, 8, 12, 16, 22, 999] };
const OLD = {
  fontSize: { 10: 1, '12.5': 1, 13: 24, 15: 28, '16.5': 1, 17: 12, 19: 3, 22: 4, 24: 4, 28: 1, 30: 1, 40: 1 },
  borderRadius: {
    2: 3,
    3: 8,
    5: 5,
    6: 18,
    7: 6,
    9: 4,
    10: 15,
    11: 5,
    13: 6,
    14: 14,
    15: 3,
    17: 3,
    18: 1,
    20: 6,
    24: 2,
    26: 1,
    28: 1,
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
