import { parse, stringify } from 'yaml';
import { mergeNote } from '../../src/sync/merge';

const fm = (fields: Record<string, unknown>, body = '') => `---\n${stringify(fields)}---\n${body}`;
function fields(text: string): Record<string, unknown> {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  return m ? parse(m[1]) : {};
}
function merged(r: ReturnType<typeof mergeNote>): string {
  if (!r.ok) throw new Error('expected a merge');
  return r.content;
}
const bodyOf = (text: string) => text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');

describe('mergeNote', () => {
  test('a field changed only locally and another only remotely: both kept', () => {
    const base = fm({ id: 'x', type: 'day', habits: {} });
    const local = fm({ id: 'x', type: 'day', habits: {}, weight: 80 });
    const remote = fm({ id: 'x', type: 'day', habits: {}, sleep: 7 });
    expect(fields(merged(mergeNote(base, local, remote)))).toMatchObject({ weight: 80, sleep: 7 });
  });

  test('same field changed to the same value on both sides: ok', () => {
    const r = mergeNote(fm({ id: 'x' }), fm({ id: 'x', weight: 80 }), fm({ id: 'x', weight: 80 }));
    expect(fields(merged(r)).weight).toBe(80);
  });

  test('same field changed to different values: not ok', () => {
    expect(mergeNote(fm({ id: 'x', w: 1 }), fm({ id: 'x', w: 2 }), fm({ id: 'x', w: 3 })).ok).toBe(false);
  });

  test('a field removed on one side and untouched on the other: removed', () => {
    const r = mergeNote(fm({ id: 'x', w: 1, s: 2 }), fm({ id: 'x', s: 2 }), fm({ id: 'x', w: 1, s: 2 }));
    expect(fields(merged(r))).toEqual({ id: 'x', s: 2 });
  });

  test('list fields compare as one value', () => {
    const base = fm({ id: 'x', items: ['a'] });
    expect(mergeNote(base, fm({ id: 'x', items: ['a', 'b'] }), fm({ id: 'x', items: ['a', 'c'] })).ok).toBe(false);
    const r = mergeNote(base, fm({ id: 'x', items: ['a', 'b'] }), fm({ id: 'x', items: ['a'] }));
    expect(fields(merged(r)).items).toEqual(['a', 'b']);
  });

  test('body changed on one side only: that body wins', () => {
    const r = mergeNote(fm({ id: 'x' }, 'old'), fm({ id: 'x' }, 'old'), fm({ id: 'x' }, 'new'));
    expect(bodyOf(merged(r))).toBe('new');
    const r2 = mergeNote(fm({ id: 'x' }, 'old'), fm({ id: 'x' }, 'mine'), fm({ id: 'x' }, 'old'));
    expect(bodyOf(merged(r2))).toBe('mine');
  });

  test('body changed on both sides: not ok', () => {
    expect(mergeNote(fm({ id: 'x' }, 'old'), fm({ id: 'x' }, 'a'), fm({ id: 'x' }, 'b')).ok).toBe(false);
  });

  test('only updated differs on both sides: ok, the later updated wins', () => {
    const base = fm({ id: 'x', updated: '2026-12-08T08:00:00.000Z' }, 'a');
    const local = fm({ id: 'x', updated: '2026-12-08T09:00:00.000Z' }, 'a');
    const remote = fm({ id: 'x', updated: '2026-12-08T10:00:00.000Z' }, 'a');
    expect(fields(merged(mergeNote(base, local, remote))).updated).toBe('2026-12-08T10:00:00.000Z');
    expect(fields(merged(mergeNote(base, remote, local))).updated).toBe('2026-12-08T10:00:00.000Z');
  });

  test('no base: two new files with different ids and fields merge; remote id and created win', () => {
    const local = fm({ id: 'L', type: 'day', created: '2026-12-08T07:00:00.000Z', weight: 80 });
    const remote = fm({ id: 'R', type: 'day', created: '2026-12-08T06:00:00.000Z', sleep: 7 });
    expect(fields(merged(mergeNote(null, local, remote)))).toMatchObject({
      id: 'R',
      type: 'day',
      created: '2026-12-08T06:00:00.000Z',
      weight: 80,
      sleep: 7,
    });
  });

  test('no base: both set the same field differently: not ok', () => {
    expect(mergeNote(null, fm({ id: 'L', w: 1 }), fm({ id: 'R', w: 2 })).ok).toBe(false);
  });

  test('either side without parseable frontmatter: not ok', () => {
    expect(mergeNote(null, 'plain text', fm({ id: 'R' })).ok).toBe(false);
    expect(mergeNote(fm({ id: 'x' }), fm({ id: 'x' }), '---\n: : bad\n---\n').ok).toBe(false);
    expect(mergeNote('no frontmatter', fm({ id: 'x' }), fm({ id: 'x' })).ok).toBe(false);
  });

  test('tags merge like any other field', () => {
    const r = mergeNote(fm({ id: 'x', tags: ['a'] }), fm({ id: 'x', tags: ['a', 'b'] }), fm({ id: 'x', tags: ['a'], w: 1 }));
    expect(fields(merged(r))).toMatchObject({ tags: ['a', 'b'], w: 1 });
  });
});

// Stage 8 (spec risk 6): Money's month files hold many rows; two devices importing offline must merge
// by row id, not become a conflict copy.
describe('mergeNote: lists of rows with ids', () => {
  const row = (id: string, amount: number) => ({ id, amount });
  test('rows added on both sides (the same month imported on two devices): all kept, once each', () => {
    const base = fm({ id: 'm', items: [row('a', 1)] });
    const local = fm({ id: 'm', items: [row('a', 1), row('b', 2), row('c', 3)] });
    const remote = fm({ id: 'm', items: [row('a', 1), row('c', 3), row('d', 4)] });
    const items = fields(merged(mergeNote(base, local, remote))).items as { id: string }[];
    expect(items.map((i) => i.id).sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  test('both files made separately (no base): the union', () => {
    const items = fields(merged(mergeNote(null, fm({ id: 'm', items: [row('a', 1)] }), fm({ id: 'm', items: [row('b', 2)] })))).items as {
      id: string;
    }[];
    expect(items.map((i) => i.id).sort()).toEqual(['a', 'b']);
  });

  test('a row changed on one side and another removed on the other: both happen', () => {
    const base = fm({ id: 'm', items: [row('a', 1), row('b', 2)] });
    const local = fm({ id: 'm', items: [row('a', 9), row('b', 2)] });
    const remote = fm({ id: 'm', items: [row('a', 1)] });
    expect(fields(merged(mergeNote(base, local, remote))).items).toEqual([row('a', 9)]);
  });

  test('the same row changed differently on both sides: a real conflict', () => {
    const base = fm({ id: 'm', items: [row('a', 1)] });
    expect(mergeNote(base, fm({ id: 'm', items: [row('a', 2)] }), fm({ id: 'm', items: [row('a', 3)] })).ok).toBe(false);
  });

  test('lists without ids still compare as one value', () => {
    expect(mergeNote(fm({ id: 'x', l: [1] }), fm({ id: 'x', l: [1, 2] }), fm({ id: 'x', l: [1, 3] })).ok).toBe(false);
  });
});

describe('mergeNote with a clash: only what clashes is set apart', () => {
  const clash = (r: ReturnType<typeof mergeNote>) => {
    if (r.ok || !r.clash) throw new Error('expected a clash');
    return r.clash;
  };

  test('the other fields merge on both sides; the file keeps the remote value, the copy mine', () => {
    const c = clash(
      mergeNote(fm({ id: 'x', q: 'a' }), fm({ id: 'x', q: 'mine', weight: 80 }), fm({ id: 'x', q: 'theirs', 'habit-bible': true })),
    );
    expect(fields(c.content)).toEqual({ id: 'x', q: 'theirs', weight: 80, 'habit-bible': true });
    expect(fields(c.mine)).toEqual({ id: 'x', q: 'mine', weight: 80, 'habit-bible': true });
    expect(c.fields).toEqual(['q']);
  });

  test('two texts below the header clash as one', () => {
    const c = clash(mergeNote(fm({ id: 'x' }, 'old'), fm({ id: 'x', w: 1 }, 'mine'), fm({ id: 'x' }, 'theirs')));
    expect(bodyOf(c.content)).toBe('theirs');
    expect(fields(c.content).w).toBe(1);
    expect(bodyOf(c.mine)).toBe('mine');
    expect(c.fields).toEqual(['(text)']);
  });

  test('of a list of rows only the row that clashes is set apart', () => {
    const rows = (...r: [string, number][]) => fm({ id: 'x', items: r.map(([id, sum]) => ({ id, sum })) });
    const c = clash(mergeNote(rows(['a', 1]), rows(['a', 2], ['m', 5]), rows(['a', 3], ['t', 6])));
    const of = (t: string) => Object.fromEntries((fields(t).items as { id: string; sum: number }[]).map((x) => [x.id, x.sum]));
    expect(of(c.content)).toEqual({ a: 3, m: 5, t: 6 });
    expect(of(c.mine)).toEqual({ a: 2, m: 5, t: 6 });
  });

  test('two Private passwords never clash: both stay in the settings', () => {
    const r = merged(mergeNote(null, fm({ id: 'L', vault: { v: 1, salt: 'mine' } }), fm({ id: 'R', vault: { v: 1, salt: 'theirs' } })));
    expect(fields(r)).toMatchObject({ vault: { salt: 'theirs' }, vaultOther: [{ v: 1, salt: 'mine' }] });
  });

  test('a new Private password on one side replaces the old one, also when the other device set its own vault', () => {
    const v = (rkSalt: string, salt: string) => ({ v: 1, salt, rkSalt });
    const base = fm({ id: 'x', vault: v('A', 'old') });
    const r = merged(mergeNote(base, fm({ id: 'x', vault: v('A', 'new') }), base));
    expect(fields(r)).toEqual({ id: 'x', vault: v('A', 'new') });
    const two = merged(mergeNote(base, fm({ id: 'x', vault: v('B', 'mine') }), fm({ id: 'x', vault: v('A', 'new') })));
    expect(fields(two)).toEqual({ id: 'x', vault: v('A', 'new'), vaultOther: [v('B', 'mine')] });
  });

  test('a Private password missing on one side stays', () => {
    const base = fm({ id: 'x', vault: { v: 1, salt: 's' } });
    expect(fields(merged(mergeNote(base, fm({ id: 'x' }), base)))).toMatchObject({ vault: { salt: 's' } });
  });
});
