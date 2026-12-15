// What the file viewer shows for each kind of file, and the upload rules — after obsidian_glass's
// file-system (viewer.js, routes-excerpt.js, vault-files-excerpt.js).

export type ViewKind = 'image' | 'pdf' | 'text' | 'csv' | 'json' | 'audio' | 'video' | 'mail' | 'sheet' | 'other';

export const extOf = (name: string) => {
  const parts = name.split('/').pop()!.split('.');
  return parts.length > 1 ? parts.pop()!.toLowerCase() : '';
};

const IMG = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif', 'heic', 'heif'];
const AUD = ['mp3', 'm4a', 'wav', 'ogg', 'aac'];
const VID = ['mp4', 'webm', 'mov', 'm4v'];
const TXT = ['txt', 'log', 'xml', 'yaml', 'yml', 'ini', 'cfg', 'conf', 'css', 'sql', 'gpx', 'kml', 'md'];
const OFFICE: Record<string, string> = {
  docx: 'Word document',
  doc: 'Word document',
  xlsx: 'Excel workbook',
  xls: 'Excel workbook',
  pptx: 'PowerPoint presentation',
  ppt: 'PowerPoint presentation',
  odt: 'Document',
  ods: 'Spreadsheet',
  zip: 'Zip archive',
  rar: 'Archive',
  '7z': 'Archive',
};

export function viewKind(name: string): ViewKind {
  const e = extOf(name);
  if (IMG.includes(e)) return 'image';
  if (e === 'pdf') return 'pdf';
  if (e === 'csv' || e === 'tsv') return 'csv';
  if (e === 'json') return 'json';
  if (TXT.includes(e)) return 'text';
  if (AUD.includes(e)) return 'audio';
  if (VID.includes(e)) return 'video';
  if (e === 'msg' || e === 'eml') return 'mail';
  if (e === 'xlsx') return 'sheet';
  return 'other';
}

export function typeLabel(name: string): string {
  const e = extOf(name);
  return OFFICE[e] ?? (e ? `${e.toUpperCase()} file` : 'File');
}

/** Rows of a CSV; the separator (; tab ,) is the one the first line has most of. */
export function parseCsv(t: string): string[][] {
  const first = t.split('\n', 1)[0];
  const sep = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const MAX_TEXT = 400_000;
const MAX_ROWS = 2000;

/** What a text file shows: the first 400 kB, JSON pretty-printed, CSV as up to 2000 rows. */
export function textView(raw: string, kind: 'text' | 'json' | 'csv'): { text: string; cut: boolean; rows?: string[][] } {
  let cut = raw.length > MAX_TEXT;
  let text = cut ? raw.slice(0, MAX_TEXT) : raw;
  if (kind === 'json') {
    try {
      text = JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      // not valid JSON: shown as it is
    }
  }
  if (kind !== 'csv') return { text, cut };
  const all = parseCsv(text);
  if (all.length > MAX_ROWS) cut = true;
  return { text, cut, rows: all.slice(0, MAX_ROWS) };
}

/** Programs, scripts, shortcuts and web pages: never uploaded, so nothing kept with a task can run. */
const RUNNABLE =
  /\.(exe|com|bat|cmd|ps1|psm1|psd1|vbs|vbe|js|jse|mjs|cjs|wsf|wsh|msi|msp|scr|pif|cpl|hta|lnk|url|reg|jar|dll|appref-ms|application|gadget|inf|scf|html?|xhtml|svgz?|chm|iso|img|vhdx?|msc|xll|docm|xlsm|pptm|sys|drv|py|pyw|sh|settingcontent-ms|rdp|library-ms|searchconnector-ms|search-ms|website|ws|diagcab|appx|msix|msixbundle)$/i;
export const refusedUpload = (name: string) => RUNNABLE.test(name.trim().replace(/[. ]+$/, ''));

/** Characters Windows and OneDrive forbid become spaces; trailing dots and spaces go (Windows drops them). */
export function safeName(name: string): string {
  const n = name
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/ {2,}/g, ' ')
    .replace(/[. ]+$/, '')
    .trim();
  return n || 'file';
}
