import { strToU8, zipSync } from 'fflate';
import { readWorkbook, excelDate } from '../../src/files/xlsx';

const book = () =>
  zipSync({
    'xl/workbook.xml': strToU8(
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Parts" sheetId="1" r:id="rId1"/><sheet name="Empty" sheetId="2" r:id="rId2"/></sheets></workbook>',
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="worksheet" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
    ),
    'xl/sharedStrings.xml': strToU8(
      '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Part</t></si><si><r><t>Qty</t></r><r><t> (pcs)</t></r></si><si><t>Bolt &amp; nut</t></si></sst>',
    ),
    'xl/styles.xml': strToU8(
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts><numFmt numFmtId="164" formatCode="dd.mm.yyyy"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="10"/></cellXfs></styleSheet>',
    ),
    'xl/worksheets/sheet1.xml': strToU8(
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
        '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="inlineStr"><is><t>Due</t></is></c></row>' +
        '<row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><f>2*2</f><v>4</v></c><c r="C2" t="b"><v>1</v></c><c r="D2" s="1"><v>46371</v></c></row>' +
        '<row r="4"><c r="B4" s="2"><v>0.125</v></c><c r="C4" t="e"><v>#DIV/0!</v></c></row>' +
        '</sheetData></worksheet>',
    ),
    'xl/worksheets/sheet2.xml': strToU8(
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData/></worksheet>',
    ),
  });

test('each sheet is read into rows: shared and inline text, formula results, dates, percent, gaps kept', () => {
  const sheets = readWorkbook(book().buffer as ArrayBuffer);
  expect(sheets.map((s) => s.name)).toEqual(['Parts', 'Empty']);
  expect(sheets[0].rows).toEqual([
    ['Part', 'Qty (pcs)', '', 'Due'],
    ['Bolt & nut', '4', 'TRUE', '15.12.2026'],
    ['', '', '', ''],
    ['', '12.5%', '#DIV/0!', ''],
  ]);
  expect(sheets[0].cut).toBe(false);
  expect(sheets[1].rows).toEqual([]);
});

test('Excel day numbers become dates', () => {
  expect(excelDate(46371)).toBe('15.12.2026');
  expect(excelDate(46371.5)).toBe('15.12.2026 12:00');
});

test('a file that is not a workbook says so', () => {
  expect(() => readWorkbook(strToU8('hello').buffer as ArrayBuffer)).toThrow('This is not an Excel workbook Kompas can read.');
});

const sheetOf = (n: number) => {
  const cells = (r: number) =>
    Array.from({ length: 20 }, (_, c) => `<c r="${String.fromCharCode(65 + c)}${r}"><v>${r * c}</v></c>`).join('');
  const rows = Array.from({ length: n }, (_, i) => `<row r="${i + 1}">${cells(i + 1)}</row>`).join('');
  return zipSync({
    'xl/workbook.xml': strToU8('<workbook xmlns:r="r"><sheets><sheet name="Big" r:id="a"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<Relationships><Relationship Id="a" Target="worksheets/sheet1.xml"/></Relationships>'),
    'xl/worksheets/sheet1.xml': strToU8(`<worksheet><sheetData>${rows}</sheetData></worksheet>`),
  }).buffer as ArrayBuffer;
};
const timed = (buf: ArrayBuffer) => {
  const t0 = performance.now();
  const sheets = readWorkbook(buf);
  return { ms: performance.now() - t0, sheets };
};

test('reading grows with the sheet, not with its square (a 10× sheet takes well under 40× as long), and stops at 2000 rows', () => {
  const small = sheetOf(200);
  const big = sheetOf(2000);
  timed(small); // warm up
  const a = timed(small).ms;
  const { ms: b } = timed(big);
  expect(b / Math.max(a, 1)).toBeLessThan(40);
  const [cut] = readWorkbook(sheetOf(2100));
  expect(cut.rows).toHaveLength(2000);
  expect(cut.cut).toBe(true);
  expect(cut.rows[1999][19]).toBe(String(2000 * 19));
});
