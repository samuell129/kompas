import { HELPER_URL } from '../../src/config';

test("HELPER_URL is the owner's helper: https, no trailing slash (paths like /calendars are appended)", () => {
  expect(HELPER_URL).toBe('https://kompas-helper.samuell129.workers.dev');
  expect(HELPER_URL.endsWith('/')).toBe(false);
});
