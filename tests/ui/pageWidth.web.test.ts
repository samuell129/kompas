// Every page shares one width (1400, as Home and the daily note), set as a CSS variable so a change
// needs no re-render. Stretching lifts it on this device and is remembered.
import { setStretched } from '../../src/ui/pageWidth';

/** The module as a fresh page load sees it (it reads the saved choice at start). */
const freshLoad = () => jest.isolateModules(() => require('../../src/ui/pageWidth'));
const css = (name: string) => document.documentElement.style.getPropertyValue(name);

test('pages start at the shared width', () => {
  localStorage.clear();
  document.documentElement.style.removeProperty('--kompas-page');
  freshLoad();
  expect(css('--kompas-page')).toBe('1400px');
  expect(css('--kompas-page-inner')).toBe('1368px');
});

test('stretching lifts both limits and the next visit keeps it', () => {
  setStretched(true);
  expect(css('--kompas-page')).toBe('none');
  expect(css('--kompas-page-inner')).toBe('none');
  document.documentElement.style.removeProperty('--kompas-page');
  freshLoad();
  expect(css('--kompas-page')).toBe('none');
  setStretched(false);
  expect(css('--kompas-page')).toBe('1400px');
  expect(localStorage.getItem('kompas.stretch')).toBeNull();
});
