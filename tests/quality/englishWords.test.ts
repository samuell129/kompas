// The screens show English; the owner's Czech values stay in the files (owner, 22 Dec).
import { EUROPE } from '../../src/collections/europeOutlines';
import { PLACE_TYPES, valueLabel } from '../../src/collections/collectionsModel';
import { CATEGORIES, categorize, categoryLabel, DEFAULT_RULES, monthInitial } from '../../src/money/moneyModel';

// The project's types don't include Node, so read the files through jest with a narrow type.
const fs = jest.requireActual('fs') as { readFileSync(path: string, encoding: 'utf8'): string; readdirSync(path: string): string[] };
const CZ = /[áčďéěíňóřšťúůýžÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]/;

test('every Money category has an English label; an own category shows as it is', () => {
  expect(CATEGORIES.map(categoryLabel)).toEqual([
    'Housing',
    'Food',
    'Transport',
    'Kids',
    'Health',
    'Entertainment',
    'Shopping',
    'Subscriptions',
    'Holiday',
    'Other',
    'Income',
  ]);
  expect(categoryLabel('Dárky')).toBe('Dárky');
  // The bank's texts are Czech, so the rules still read Czech words and save the same category.
  expect(categorize('Lékárna U Anděla', '', -80, DEFAULT_RULES)).toBe('Zdraví');
  expect(['2026-01', '2026-02', '2026-12'].map(monthInitial)).toEqual(['J', 'F', 'D']);
});

test('place types and the map’s countries are English', () => {
  for (const p of PLACE_TYPES) expect(valueLabel(p)).not.toMatch(CZ);
  expect(EUROPE).toHaveLength(49);
  for (const c of EUROPE) expect(c.name).not.toMatch(CZ);
  expect(EUROPE.find((c) => c.id === 'CZ')?.name).toBe('Czechia');
});

test('no Czech labels or placeholders in Money, God, collections and Health & Fitness', () => {
  const files = ['money', 'god', 'collections', 'fitness'].flatMap((d) =>
    fs
      .readdirSync(`src/${d}`)
      .filter((f) => /\.tsx?$/.test(f))
      .map((f) => `src/${d}/${f}`),
  );
  expect(files.length).toBeGreaterThan(20);
  // Kept on purpose: the currency, and the owner's mountain ranges as region examples.
  const kept = /Kč|ŠUMAVA|JESENÍKY/g;
  const found = files.flatMap((f) =>
    fs
      .readFileSync(f, 'utf8')
      .split('\n')
      .filter((l) => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l))
      .flatMap((l) => l.match(/(?:label|placeholder|title|text|line|sub|bodyHint)(?:=|: )\{?(['"`]).*?\1/g) ?? [])
      .filter((m) => CZ.test(m.replace(kept, ''))),
  );
  expect(found).toEqual([]);
});
