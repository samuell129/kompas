import { normaliseHex } from '../../src/settings/ColourPicker';

test.each([
  ['#1a7f6b', '#1A7F6B'],
  ['1a7f6b', '#1A7F6B'],
  [' #abc ', '#AABBCC'],
  ['blue', null],
  ['#12345', null],
  ['', null],
])('normaliseHex(%p) is %p', (input, out) => {
  expect(normaliseHex(input)).toBe(out);
});
