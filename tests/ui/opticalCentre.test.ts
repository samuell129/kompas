import { Platform } from 'react-native';
import { opticalCentre } from '../../src/ui/opticalCentre';

test('a date starting with "1" is nudged left; others are not', () => {
  const x = (n: number) => (opticalCentre(n).transform as { translateX?: number }[]).find((p) => 'translateX' in p)?.translateX;
  expect(x(18)).toBeLessThan(0);
  expect(x(1)).toBeLessThan(0);
  expect(x(24)).toBe(0);
});

test('on web the digits are lifted half a pixel (the text line keeps room for descenders)', () => {
  const y = (opticalCentre(5).transform as { translateY?: number }[]).find((p) => 'translateY' in p)?.translateY;
  expect(y).toBe(Platform.OS === 'web' ? -0.5 : 0);
});
