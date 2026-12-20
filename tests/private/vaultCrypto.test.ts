// The Private folders' encryption (docs/mockups/folders.png): a random key encrypts the notes; the
// password and the recovery key each lock a copy of it. Nothing here is ever readable without one.
import {
  changePassword,
  createVault,
  decryptText,
  encryptText,
  makePrivateFile,
  readPrivateFile,
  readVaultHeader,
  unlockWithPassword,
  unlockWithRecovery,
} from '../../src/private/vaultCrypto';

const FAST = 1000; // PBKDF2 rounds for tests; the app uses 600 000

test('a vault opens with its password and its recovery key, and not with a wrong one', async () => {
  const { header, recoveryKey, key } = await createVault('correct horse battery', FAST);
  expect(recoveryKey).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/);
  const secret = await encryptText(key, 'Passport 123456');

  const byPassword = await unlockWithPassword(header, 'correct horse battery');
  expect(byPassword).not.toBeNull();
  expect(await decryptText(byPassword!, secret)).toBe('Passport 123456');

  const byRecovery = await unlockWithRecovery(header, recoveryKey.toLowerCase().replace(/-/g, ' '));
  expect(await decryptText(byRecovery!, secret)).toBe('Passport 123456');

  expect(await unlockWithPassword(header, 'correct horse batterY')).toBeNull();
  expect(await unlockWithRecovery(header, 'AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA')).toBeNull();
});

test('the header holds no secret: no password, no key, no recovery key in it', async () => {
  const { header, recoveryKey } = await createVault('correct horse battery', FAST);
  const text = JSON.stringify(header);
  expect(text).not.toContain('correct horse');
  expect(text).not.toContain(recoveryKey);
  expect(readVaultHeader(JSON.parse(text))).toEqual(header);
  expect(readVaultHeader({ v: 1 })).toBeNull();
  expect(readVaultHeader(undefined)).toBeNull();
});

test('each encryption is different (a fresh random start), and changed text is refused', async () => {
  const { key } = await createVault('correct horse battery', FAST);
  const a = await encryptText(key, 'same words');
  const b = await encryptText(key, 'same words');
  expect(a).not.toBe(b);
  const broken = a.slice(0, -4) + (a.endsWith('AAAA') ? 'BBBB' : 'AAAA');
  await expect(decryptText(key, broken)).rejects.toThrow();
});

test('a private file: its folder readable, its text scrambled', async () => {
  const { key } = await createVault('correct horse battery', FAST);
  const note = '---\nfolder: id\ntags: []\n---\n# Passport\n\nNumber 123456';
  const file = makePrivateFile('id', await encryptText(key, note));
  expect(file).not.toContain('Passport');
  expect(file).not.toContain('123456');
  const read = readPrivateFile(file)!;
  expect(read.folder).toBe('id');
  expect(await decryptText(key, read.data)).toBe(note);
  expect(readPrivateFile('# just a note')).toBeNull();
});

test('a new password after the recovery key: the old password stops working, the notes stay readable', async () => {
  const { header, recoveryKey, key } = await createVault('correct horse battery', FAST);
  const secret = await encryptText(key, 'Passport 123456');
  const opened = (await unlockWithRecovery(header, recoveryKey))!;
  const next = await changePassword(header, opened, 'new long password');
  expect(await unlockWithPassword(next, 'correct horse battery')).toBeNull();
  expect(await decryptText((await unlockWithPassword(next, 'new long password'))!, secret)).toBe('Passport 123456');
  expect(await decryptText((await unlockWithRecovery(next, recoveryKey))!, secret)).toBe('Passport 123456');
});
