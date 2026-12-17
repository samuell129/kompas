// Text size in the page menu: 80–150 % for all of Kompas on this device, in steps of 10, remembered.
import { setTextSize, stepTextSize, textSize } from '../../src/ui/textSize';

const freshLoad = () => jest.isolateModules(() => require('../../src/ui/textSize'));
const zoom = () => document.documentElement.style.getPropertyValue('--kompas-zoom');

test('starts at 100 % and steps up and down within 80–150', () => {
  setTextSize(100);
  expect(textSize()).toBe(100);
  stepTextSize(1);
  expect(textSize()).toBe(110);
  expect(zoom()).toBe('1.1');
  setTextSize(150);
  stepTextSize(1);
  expect(textSize()).toBe(150);
  setTextSize(80);
  stepTextSize(-1);
  expect(textSize()).toBe(80);
});

test('the next visit keeps it; 100 % saves nothing', () => {
  setTextSize(120);
  expect(localStorage.getItem('kompas.textSize')).toBe('120');
  document.documentElement.style.removeProperty('--kompas-zoom');
  freshLoad();
  expect(zoom()).toBe('1.2');
  setTextSize(100);
  expect(localStorage.getItem('kompas.textSize')).toBeNull();
  expect(zoom()).toBe('');
});
