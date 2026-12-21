// The Travel map's town names are in the app's own font, not the browser's default serif (owner, 21 Dec).
import { townLabel } from '../../src/collections/TravelMap';

test('a town name on the map uses the app font, medium weight, readable size, scaled with the zoom', () => {
  const l = townLabel(1);
  expect(l.fontFamily).toMatch(/system-ui|sans-serif|System/);
  expect(l.fontWeight).toBe('500');
  expect(l.fontSize).toBeGreaterThanOrEqual(11);
  expect(townLabel(2).fontSize).toBe(l.fontSize / 2);
});
