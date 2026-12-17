import { uploadReason } from '../../src/files/FilesSection';
import { Offline } from '../../src/graph/GraphClient';
import { Unauthorized } from '../../src/auth/types';

test('a failed upload says why in plain words', () => {
  expect(uploadReason(new Offline())).toBe('no internet connection');
  expect(uploadReason(new Unauthorized())).toBe('signed out, sign in again in Settings');
  expect(uploadReason(new Error('OneDrive said 507: {}'))).toBe('your OneDrive is full');
  expect(uploadReason(new Error('OneDrive said 429: slow down'))).toBe('OneDrive is busy, try again in a minute');
  expect(uploadReason(new Error('OneDrive said 503: '))).toBe('OneDrive is busy, try again in a minute');
  expect(uploadReason(new Error('OneDrive said 403: no'))).toBe('OneDrive refused it (403)');
  expect(uploadReason(new Error('OneDrive said 500: boom'))).toBe('OneDrive had a problem (500)');
  expect(uploadReason(new Error('Upload session expired'))).toBe('Upload session expired');
  expect(uploadReason('weird')).toBe('something went wrong');
});
