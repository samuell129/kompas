// Tags on notes (owner's pick A, 17 Dec, docs/mockups/note-tags.png): a row under the title, saved in
// the note's header as tags: [...]; small letters, spaces become dashes, accents kept.
import { cleanTag, searchParts, suggestTags, tagCounts } from '../../src/notes/noteTags';

test('cleanTag: small letters, no #, spaces become dashes, accents kept', () => {
  expect(cleanTag('  #Recipe ')).toBe('recipe');
  expect(cleanTag('To  Read')).toBe('to-read');
  expect(cleanTag('Zamyšlení')).toBe('zamyšlení');
  expect(cleanTag('a,b')).toBe('ab');
  expect(cleanTag(' # ')).toBe('');
});

test('tagCounts: every tag with how many notes have it, most used first', () => {
  expect(tagCounts([['recipe', 'soup'], ['recipe'], ['idea'], []])).toEqual([
    { tag: 'recipe', n: 2 },
    { tag: 'idea', n: 1 },
    { tag: 'soup', n: 1 },
  ]);
});

test('suggestTags: tags already used, starting with the typed letters first, not ones the note has', () => {
  const all = [
    { tag: 'recipe', n: 12 },
    { tag: 'soup', n: 4 },
    { tag: 'sourdough', n: 2 },
    { tag: 'leek-soup', n: 1 },
  ];
  expect(suggestTags(all, 'sou', [])).toEqual(['soup', 'sourdough', 'leek-soup']);
  expect(suggestTags(all, 'SOU', ['soup'])).toEqual(['sourdough', 'leek-soup']);
  expect(suggestTags(all, '', ['recipe'])).toEqual(['soup', 'sourdough', 'leek-soup']);
});

test('searchParts: #words are tags, the rest is text', () => {
  expect(searchParts('#Recipe bean #winter')).toEqual({ tags: ['recipe', 'winter'], text: 'bean' });
  expect(searchParts('bean soup')).toEqual({ tags: [], text: 'bean soup' });
  expect(searchParts('#')).toEqual({ tags: [], text: '' });
});
