import { parseCsv, refusedUpload, safeName, textView, typeLabel, viewKind } from '../../src/files/viewKind';

test('what the viewer shows for each kind of file', () => {
  const k = (n: string) => viewKind(n);
  expect(
    [
      'a.JPG',
      'a.png',
      'a.heic',
      'a.pdf',
      'a.txt',
      'a.csv',
      'a.tsv',
      'a.json',
      'a.mp3',
      'a.m4a',
      'a.mp4',
      'a.mov',
      'a.msg',
      'a.eml',
      'a.docx',
      'a',
    ].map(k),
  ).toEqual([
    'image',
    'image',
    'image',
    'pdf',
    'text',
    'csv',
    'csv',
    'json',
    'audio',
    'audio',
    'video',
    'video',
    'mail',
    'mail',
    'other',
    'other',
  ]);
  expect(typeLabel('a.xlsx')).toBe('Excel workbook');
  expect(typeLabel('a.xyz')).toBe('XYZ file');
  expect(typeLabel('noext')).toBe('File');
});

test('CSV: the separator is guessed from the first line and quotes are handled', () => {
  expect(parseCsv('a;b;c\n1;"x;y";3\r\n')).toEqual([
    ['a', 'b', 'c'],
    ['1', 'x;y', '3'],
  ]);
  expect(parseCsv('a,b\n"say ""hi""",2')).toEqual([
    ['a', 'b'],
    ['say "hi"', '2'],
  ]);
  expect(parseCsv('a\tb\n1\t2')).toEqual([
    ['a', 'b'],
    ['1', '2'],
  ]);
});

test('text is cut at 400 kB and CSV at 2000 rows; JSON is pretty-printed', () => {
  expect(textView('x'.repeat(400_001), 'text')).toEqual({ text: 'x'.repeat(400_000), cut: true });
  expect(textView('{"a":1}', 'json')).toEqual({ text: '{\n  "a": 1\n}', cut: false });
  expect(textView('{bad', 'json')).toEqual({ text: '{bad', cut: false });
  const v = textView(Array.from({ length: 2500 }, (_, i) => `${i};x`).join('\n'), 'csv');
  expect(v.rows).toHaveLength(2000);
  expect(v.cut).toBe(true);
});

test('programs and scripts are refused; names lose what Windows forbids', () => {
  expect(['setup.exe', 'run.BAT', 'x.ps1', 'a.js', 'page.html', 'link.lnk', 'm.xlsm', 'a.pdf', 'a.msg'].map(refusedUpload)).toEqual([
    true,
    true,
    true,
    true,
    true,
    true,
    true,
    false,
    false,
  ]);
  expect(safeName('a<b>:c?.pdf')).toBe('a b c .pdf');
  expect(safeName('report.pdf. ')).toBe('report.pdf');
  expect(safeName('  ')).toBe('file');
});
