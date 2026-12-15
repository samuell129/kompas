import { fileKind, filesOf, filesFolder, openWay, sizeLabel, withFile, withoutFile } from '../../src/files/attachments';

test('files are read from keyed fields, oldest first, and bad ones are skipped', () => {
  const f = {
    title: 'x',
    'file-b': { name: 'b.jpg', path: 'files/tasks/T/b.jpg', size: 2048, added: '2026-12-15' },
    'file-a': { name: 'a.pdf', path: 'files/tasks/T/a.pdf', size: 10, added: '2026-12-14' },
    'file-c': 'broken',
  };
  expect(filesOf(f).map((x) => x.key)).toEqual(['a', 'b']);
  const added = withFile(f, { key: 'z', name: 'z.msg', path: 'files/tasks/T/z.msg', size: 1, added: '2026-12-16' });
  expect(added['file-z']).toEqual({ name: 'z.msg', path: 'files/tasks/T/z.msg', size: 1, added: '2026-12-16' });
  expect(withoutFile(added, 'a')['file-a']).toBeUndefined();
});

test('kinds, sizes and the folder', () => {
  expect(['x.PDF', 'p.jpg', 'p.jpeg', 'p.png', 'p.HEIC', 'mail.msg', 'mail.eml', 'a.zip'].map(fileKind)).toEqual([
    'pdf',
    'image',
    'image',
    'image',
    'image',
    'email',
    'email',
    'other',
  ]);
  expect([500, 2048, 482113, 5 * 1024 * 1024].map(sizeLabel)).toEqual(['500 B', '2 KB', '471 KB', '5.0 MB']);
  expect(filesFolder('tasks', 'T1')).toBe('files/tasks/T1');
});

test('how a file opens: in a tab, in OneDrive, or as a download', () => {
  const pc = { web: true, ios: false };
  const iphone = { web: true, ios: true };
  const app = { web: false, ios: true };
  expect(openWay('a.pdf', pc)).toBe('tab');
  expect(openWay('a.jpg', iphone)).toBe('tab');
  expect(openWay('a.heic', iphone)).toBe('tab');
  expect(openWay('a.heic', pc)).toBe('onedrive');
  expect(openWay('a.msg', pc)).toBe('onedrive');
  expect(openWay('a.msg', iphone)).toBe('onedrive');
  expect(openWay('a.docx', pc)).toBe('onedrive');
  expect(openWay('a.pdf', app)).toBe('onedrive');
});
