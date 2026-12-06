import { slugify, uniqueName, inboxFileName } from '../../src/model/naming';

describe('naming', () => {
  it('slugify', () => {
    expect(slugify('Shopping List')).toBe('shopping-list');
    expect(slugify('Nákupný zoznam')).toBe('nakupny-zoznam');
    expect(slugify('a<b>:c"/d\\e|f?g*')).toBe('a-b-c-d-e-f-g');
    expect(slugify('🎉🎉')).toBe('untitled');
    expect(slugify('   ')).toBe('untitled');
    expect(slugify('x'.repeat(100)).length).toBe(60);
  });
  it('slugify avoids reserved names', () => {
    expect(slugify('Con')).toBe('con-note');
    expect(slugify('NUL')).toBe('nul-note');
    expect(slugify('lpt1')).toBe('lpt1-note');
    expect(slugify('COM1')).toBe('com1-note');
    expect(slugify('console')).toBe('console');
  });
  it('uniqueName', () => {
    expect(uniqueName('notes', 'a', new Set())).toBe('notes/a.md');
    expect(uniqueName('notes', 'a', new Set(['notes/a.md', 'notes/a-2.md']))).toBe('notes/a-3.md');
    expect(uniqueName('notes', 'a', new Set(['notes/A.md']))).toBe('notes/a-2.md');
  });
  it('inboxFileName', () => {
    const d = new Date(2026, 11, 6, 14, 32, 0);
    expect(inboxFileName(d, 'pc')).toBe('inbox/2026-12-06-143200-pc.md');
    expect(inboxFileName(d, 'iphone')).not.toBe(inboxFileName(d, 'pc'));
  });
});
