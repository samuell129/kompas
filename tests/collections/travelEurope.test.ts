// The Travel map shows Europe when places are abroad (owner 21 Dec, docs/mockups/travel-europe.png).
import { countryAt, mapView, project, viewOf } from '../../src/collections/TravelMap';

test('countryAt finds the country of a GPS point, and nothing at sea', () => {
  expect(countryAt(14.42, 50.08)).toBe('CZ'); // Praha
  expect(countryAt(11.84, 46.41)).toBe('IT'); // Dolomity
  expect(countryAt(2.17, 41.39)).toBe('ES'); // Barcelona
  expect(countryAt(20.06, 49.12)).toBe('SK'); // Štrbské Pleso
  expect(countryAt(16.37, 48.21)).toBe('AT'); // Vídeň
  expect(countryAt(5.0, 43.0)).toBeUndefined(); // the sea off Marseille
});

test('only Czech places: the map is Czechia, as before; zoomed it is the region as before', () => {
  const cz = [project(13.82, 48.99), project(14.16, 48.63)];
  expect(mapView([], false)).toEqual(viewOf([]));
  expect(mapView(cz, false)).toEqual(viewOf([]));
  expect(mapView(cz, true)).toEqual(viewOf(cz));
});

test('a place abroad: the view holds every pin and keeps the map’s shape', () => {
  const pts = [project(13.82, 48.99), project(2.17, 41.39), project(11.84, 46.41)];
  const v = mapView(pts, false);
  for (const [x, y] of pts) {
    expect(x).toBeGreaterThan(v.x);
    expect(x).toBeLessThan(v.x + v.w);
    expect(y).toBeGreaterThan(v.y);
    expect(y).toBeLessThan(v.y + v.h);
  }
  expect(v.w / v.h).toBeCloseTo(560 / 330, 5);
  // A region abroad zooms to its own pins: the Dolomites, not all of Europe.
  const dol = mapView([project(11.84, 46.41), project(12.0, 46.5)], true);
  expect(dol.w).toBeLessThan(600);
});
