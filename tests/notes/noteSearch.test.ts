// Search over every note in a section: titles and text (plan 2026-12-16-health-sections, Task 2).
import { fold, highlight, matchNote, previewLine } from '../../src/notes/noteSearch';

const BODY = '# Blood test Nov 2026\n\nVitamin D low (18 ng/ml), iron fine. Ferritin 80.\n';

test('the preview is the first line after the title, without markdown marks', () => {
  expect(previewLine(BODY)).toBe('Vitamin D low (18 ng/ml), iron fine. Ferritin 80.');
  expect(previewLine('# Only a title\n')).toBe('');
  expect(previewLine('# T\n\n- **Milk**, eggs\n')).toBe('Milk, eggs');
});

test('an empty query matches with the preview line', () => {
  expect(matchNote('Blood test Nov 2026', BODY, '  ')).toEqual({ snippet: previewLine(BODY) });
});

test('a word in the title matches; the snippet is the preview', () => {
  expect(matchNote('Blood test Nov 2026', BODY, 'blood')).toEqual({ snippet: previewLine(BODY) });
});

test('a word in the text matches, case and accents ignored', () => {
  expect(matchNote('Blood test', BODY, 'FERRITIN')).not.toBeNull();
  expect(matchNote('Jídelníček', '# Jídelníček\n\nOvesná kaše\n', 'ovesna')).not.toBeNull();
  expect(matchNote('Plan', '# Plan\n\nnothing\n', 'jidelnicek')).toBeNull();
});

test('every word must be found somewhere', () => {
  expect(matchNote('Blood test', BODY, 'vitamin iron')).not.toBeNull();
  expect(matchNote('Blood test', BODY, 'vitamin zinc')).toBeNull();
});

test('the snippet is cut around the first hit in the text, with …', () => {
  const long = `# T\n\n${'a'.repeat(80)} the vitamin D part ${'b'.repeat(120)}\n`;
  const m = matchNote('T', long, 'vitamin')!;
  expect(m.snippet.startsWith('…')).toBe(true);
  expect(m.snippet.endsWith('…')).toBe(true);
  expect(m.snippet).toContain('the vitamin D part');
  expect(m.snippet.length).toBeLessThan(120);
});

test('fold drops accents and case, one character for each', () => {
  expect(fold('Jídelníček Ž')).toBe('jidelnicek z');
});

test('highlight marks every hit, accents ignored, keeping the original letters', () => {
  expect(highlight('Ovesná kaše, ovesná', 'ovesna')).toEqual([
    { text: 'Ovesná', hit: true },
    { text: ' kaše, ', hit: false },
    { text: 'ovesná', hit: true },
  ]);
  expect(highlight('plain', '')).toEqual([{ text: 'plain', hit: false }]);
});
