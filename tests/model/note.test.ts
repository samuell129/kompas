import { parseNote, serializeNote, extractTitle } from '../../src/model/note';

describe('note format', () => {
  it('round-trips known and unknown fields', () => {
    const text =
      '---\nid: 01ARZ3NDEKTSV4RRFFQ69G5FAV\ntype: idea\ncreated: 2026-12-06T10:00:00Z\ntags:\n  - a\n  - b\ncolor: red\n---\nhello\r\nworld\r\n';
    const p = parseNote(text);
    expect(p.extra.color).toBe('red');
    expect(p.type).toBe('idea');
    expect(p.tags).toEqual(['a', 'b']);
    const again = parseNote(serializeNote(p));
    expect(again.extra.color).toBe('red');
    expect(again.body).toBe(p.body);
    expect(again.body).toBe('hello\r\nworld\r\n');
    expect(again.id).toBe('01ARZ3NDEKTSV4RRFFQ69G5FAV');
  });
  it('file without frontmatter', () => {
    expect(parseNote('hello')).toMatchObject({ id: null, type: 'note', hadFrontmatter: false, body: 'hello' });
  });
  it('serialize adds id and created when missing', () => {
    const out = serializeNote(parseNote('hello'));
    expect(out).toMatch(/^---\nid: [0-9A-HJKMNP-TV-Z]{26}\n/);
    expect(out).toMatch(/\ncreated: /);
  });
  it('serializes keys in order', () => {
    const out = serializeNote({ id: 'X', type: 'note', created: 'c', updated: 'u', tags: ['t'], extra: { zed: 1 }, body: 'b', hadFrontmatter: true });
    const keys = out.split('---')[1].match(/^[a-z]+(?=:)/gm);
    expect(keys).toEqual(['id', 'type', 'created', 'updated', 'tags', 'zed']);
  });
  it('extractTitle', () => {
    expect(extractTitle('# Shopping list\nmilk')).toBe('Shopping list');
    expect(extractTitle('\n\nfirst line\nmore')).toBe('first line');
    expect(extractTitle('')).toBe('');
  });
  it('extractTitle: a "#hashtag" first line is text, not a heading (a heading needs a space after #)', () => {
    expect(extractTitle('#hashtag and more\nbody')).toBe('#hashtag and more');
    expect(extractTitle('#idea')).toBe('#idea');
    expect(extractTitle('## Two words')).toBe('Two words');
    expect(extractTitle('#\nnext')).toBe('');
  });
  it('invalid YAML is treated as body', () => {
    const text = '---\n: : bad\n---\nx';
    const p = parseNote(text);
    expect(p.hadFrontmatter).toBe(false);
    expect(p.body).toBe(text);
  });
});

test('parseNote keeps an unknown type such as day', () => {
  const p = parseNote('---\nid: a\ntype: day\n---\n');
  expect(p.type).toBe('day');
  expect(serializeNote(p)).toContain('type: day');
});

test('parseNote falls back to note when type is missing or not a string', () => {
  expect(parseNote('---\nid: a\n---\n').type).toBe('note');
  expect(parseNote('---\nid: a\ntype: 5\n---\n').type).toBe('note');
});
