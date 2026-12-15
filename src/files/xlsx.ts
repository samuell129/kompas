// Reads an Excel workbook (.xlsx) in the browser, so the file viewer can show its sheets as tables.
// An .xlsx is a zip of XML files: the sheet list, the shared text, the number formats and one file per sheet.
import { strFromU8, unzipSync } from 'fflate';

export interface Sheet {
  name: string;
  rows: string[][];
  cut: boolean;
}

const MAX_ROWS = 2000;
const MAX_COLS = 200;

/** Excel's day number (days since 30.12.1899, the fraction is the time) as dd.mm.yyyy [hh:mm]. */
export function excelDate(serial: number): string {
  const ms = Math.round((serial - 25569) * 86400) * 1000;
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  const day = `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
  const time = d.getUTCHours() || d.getUTCMinutes() ? ` ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}` : '';
  return serial < 1 ? time.trim() || '00:00' : day + time;
}

const xml = (files: Record<string, Uint8Array>, path: string) => {
  const f = files[path];
  return f ? new DOMParser().parseFromString(strFromU8(f), 'application/xml') : null;
};
/** Every element named `tag` under `node`, walked by hand: a copied live element list is slow on big sheets. */
const all = (node: Document | Element | null, tag: string) => {
  const out: Element[] = [];
  const walk = (e: Element | null) => {
    for (; e; e = e.nextElementSibling) {
      if (e.localName === tag) out.push(e);
      walk(e.firstElementChild);
    }
  };
  if (node) walk(node.firstElementChild);
  return out;
};
const kids = (node: Element, tag: string) => {
  const out: Element[] = [];
  for (let e = node.firstElementChild; e; e = e.nextElementSibling) if (e.localName === tag) out.push(e);
  return out;
};
const textOf = (node: Element) =>
  all(node, 't')
    .filter((t) => t.parentElement?.localName !== 'rPh') // phonetic hints are not part of the text
    .map((t) => t.textContent ?? '')
    .join('');

const DATE_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
const isDateCode = (code: string) => /[dmyhs]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''));

/** Column index of a cell reference such as "AB12" (A = 0). */
const colOf = (ref: string) => {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + ch.toUpperCase().charCodeAt(0) - 64;
  return n - 1;
};

const num = (v: string) => String(Number(Number(v).toPrecision(15)));

export function readWorkbook(buf: ArrayBuffer): Sheet[] {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(new Uint8Array(buf), {
      filter: (f) => (f.name.startsWith('xl/') && f.name.endsWith('.xml')) || f.name.endsWith('.rels'),
    });
  } catch {
    files = {};
  }
  const book = xml(files, 'xl/workbook.xml');
  if (!book) throw new Error('This is not an Excel workbook Kompas can read.');

  const targets = new Map(
    all(xml(files, 'xl/_rels/workbook.xml.rels'), 'Relationship').map((r) => {
      const t = r.getAttribute('Target') ?? '';
      return [r.getAttribute('Id'), t.startsWith('/') ? t.slice(1) : `xl/${t}`] as const;
    }),
  );
  const shared = all(xml(files, 'xl/sharedStrings.xml'), 'si').map(textOf);

  const styles = xml(files, 'xl/styles.xml');
  const codes = new Map(all(styles, 'numFmt').map((f) => [Number(f.getAttribute('numFmtId')), f.getAttribute('formatCode') ?? '']));
  const xfs = all(styles, 'cellXfs').flatMap((x) => kids(x, 'xf'));
  const kindOf = xfs.map((xf): 'date' | 'percent' | 'number' => {
    const id = Number(xf.getAttribute('numFmtId') ?? 0);
    const code = codes.get(id) ?? '';
    if (DATE_IDS.has(id) || (codes.has(id) && isDateCode(code))) return 'date';
    if (id === 9 || id === 10 || code.includes('%')) return 'percent';
    return 'number';
  });

  const value = (c: Element): string => {
    const t = c.getAttribute('t');
    const v = kids(c, 'v')[0]?.textContent ?? '';
    if (t === 's') return shared[Number(v)] ?? '';
    if (t === 'inlineStr') return kids(c, 'is').map(textOf).join('');
    if (t === 'b') return v === '1' ? 'TRUE' : 'FALSE';
    if (t === 'str' || t === 'e') return v;
    if (v === '') return '';
    const kind = kindOf[Number(c.getAttribute('s') ?? 0)] ?? 'number';
    if (kind === 'date') return excelDate(Number(v));
    if (kind === 'percent') return `${num(String(Number(v) * 100))}%`;
    return num(v);
  };

  return all(book, 'sheet').map((s) => {
    const id = s.getAttribute('r:id') ?? Array.from(s.attributes).find((a) => a.localName === 'id')?.value;
    const doc = xml(files, targets.get(id ?? null) ?? '');
    const rows: string[][] = [];
    let cut = false;
    let width = 0;
    for (const r of all(doc, 'row')) {
      const at = Number(r.getAttribute('r') ?? rows.length + 1) - 1;
      if (at >= MAX_ROWS) {
        cut = true;
        break;
      }
      while (rows.length <= at) rows.push([]);
      const row = rows[at];
      for (const c of kids(r, 'c')) {
        const ref = c.getAttribute('r');
        const col = ref ? colOf(ref) : row.length;
        if (col >= MAX_COLS) {
          cut = true;
          continue;
        }
        const v = value(c);
        if (v === '') continue;
        while (row.length < col) row.push('');
        row[col] = v;
        width = Math.max(width, col + 1);
      }
    }
    while (rows.length && rows[rows.length - 1].length === 0) rows.pop();
    for (const row of rows) while (row.length < width) row.push('');
    return { name: s.getAttribute('name') ?? 'Sheet', rows, cut };
  });
}
