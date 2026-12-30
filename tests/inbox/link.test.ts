import { asLink, linkDomain } from '../../src/inbox/link';

test('asLink: "  https://a.cz/x " → "https://a.cz/x"; "see https://a.cz" → null', () => {
  expect(asLink('  https://a.cz/x ')).toBe('https://a.cz/x');
  expect(asLink('http://example.com')).toBe('http://example.com');
  expect(asLink('see https://a.cz')).toBeNull();
  expect(asLink(' www.a.cz/x')).toBe('https://www.a.cz/x');
  expect(asLink('www.a')).toBeNull();
  expect(asLink('https://a.cz two')).toBeNull();
  expect(asLink('ftp://a.cz')).toBeNull();
  expect(asLink('https://')).toBeNull();
});

test('linkDomain drops www.', () => {
  expect(linkDomain('https://www.youtube.com/watch?v=1')).toBe('youtube.com');
  expect(linkDomain('nonsense')).toBe('');
});
