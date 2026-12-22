// Colored labels (areas, priorities, habits) keep their hue but must read: 4.5:1 on the worst card.
import { HABIT_COLOURS } from '../../src/settings/ColourPicker';
import { calendarAreaColor } from '../../src/settings/sharedSettings';
import { contrastOf, readable, tintOver, underWhite, WORST_CARD } from '../../src/ui/readable';

const COLORS = [
  ...HABIT_COLOURS.map((c) => c.hex),
  calendarAreaColor('personal')!,
  calendarAreaColor('work')!,
  '#8E8E93',
  '#000000',
  '#ffffff',
];

test.each(COLORS)('%s reads as text, plain and on its own tint, in light and dark', (c) => {
  for (const dark of [false, true])
    for (const tint of [0, 0.14, 0.26]) {
      const back = tintOver(WORST_CARD[dark ? 'dark' : 'light'], c, tint);
      expect(contrastOf(readable(c, dark, tint), back)).toBeGreaterThanOrEqual(4.5);
    }
});

test('a color that already reads stays as it is, and one that is not a hex color is left alone', () => {
  expect(readable('#1d1d1f', false)).toBe('#1d1d1f');
  expect(readable('rebeccapurple', false)).toBe('rebeccapurple');
});

test.each(COLORS)('white letters read on a badge of %s', (c) => {
  expect(contrastOf('#ffffff', underWhite(c))).toBeGreaterThanOrEqual(4.5);
});
