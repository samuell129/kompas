// Outlook keeps many messages only as RTF with the original HTML wrapped inside (\fromhtml1, [MS-OXRTFEX]).
// This unwraps that HTML. Ported from obsidian_glass's file-system (rtf-html.js). Returns null when the
// RTF doesn't carry HTML.
const CHARSET_CP: Record<number, number> = {
  0: 1252,
  2: 1252,
  77: 10000,
  128: 932,
  129: 949,
  134: 936,
  136: 950,
  161: 1253,
  162: 1254,
  163: 1258,
  177: 1255,
  178: 1256,
  186: 1257,
  204: 1251,
  222: 874,
  238: 1250,
};
const LABEL: Record<number, string> = { 932: 'shift_jis', 936: 'gbk', 949: 'euc-kr', 950: 'big5', 10000: 'macintosh', 65001: 'utf-8' };
const SPECIAL: Record<string, string> = {
  par: '\r\n',
  line: '\r\n',
  tab: '\t',
  lquote: '‘',
  rquote: '’',
  ldblquote: '“',
  rdblquote: '”',
  bullet: '•',
  endash: '–',
  emdash: '—',
  emspace: ' ',
  enspace: ' ',
  qmspace: ' ',
};
const SKIP = new Set([
  'fonttbl',
  'colortbl',
  'stylesheet',
  'info',
  'pict',
  'object',
  'header',
  'footer',
  'listtable',
  'listoverridetable',
  'rsidtbl',
  'generator',
  'xmlnstbl',
]);

interface St {
  skip: boolean;
  html: boolean;
  sup: boolean;
  uc: number;
  font: number;
  fontDef: number;
  fonttbl?: boolean;
}

export function rtfToHtml(rtf: string | Uint8Array): string | null {
  const s = typeof rtf === 'string' ? rtf : new TextDecoder('latin1').decode(rtf);
  if (!/\\fromhtml1/.test(s.slice(0, 2000))) return null;
  const fonts = new Map<number, number>();
  let ansiCp = 1252;
  let out = '';
  let bytes: number[] = [];
  let st: St = { skip: false, html: false, sup: false, uc: 1, font: -1, fontDef: -1 };
  const stack: St[] = [];
  let pending = 0; // characters still to skip after a \u
  const cp = () => (st.font >= 0 && fonts.has(st.font) ? fonts.get(st.font)! : ansiCp);
  const visible = () => !st.skip && !st.fonttbl && (st.html || !st.sup);
  const flush = () => {
    if (!bytes.length) return;
    let t: string;
    try {
      t = new TextDecoder(LABEL[cp()] || 'windows-' + cp()).decode(new Uint8Array(bytes));
    } catch {
      t = new TextDecoder('windows-1252').decode(new Uint8Array(bytes));
    }
    out += t;
    bytes = [];
  };
  const emit = (c: string) => {
    if (pending > 0) {
      pending--;
      return;
    }
    if (visible()) {
      flush();
      out += c;
    }
  };
  const emitByte = (b: number) => {
    if (pending > 0) {
      pending--;
      return;
    }
    if (visible()) bytes.push(b);
  };
  for (let i = 0; i < s.length;) {
    const c = s[i];
    if (c === '{') {
      flush();
      stack.push(st);
      st = { ...st, fontDef: -1 };
      i++;
      continue;
    }
    if (c === '}') {
      flush();
      st = stack.pop() || st;
      i++;
      continue;
    }
    if (c === '\r' || c === '\n') {
      i++;
      continue;
    }
    if (c !== '\\') {
      emit(c);
      i++;
      continue;
    }
    const n = s[i + 1];
    if (n === "'") {
      emitByte(parseInt(s.substr(i + 2, 2), 16));
      i += 4;
      continue;
    }
    if (n === '\\' || n === '{' || n === '}') {
      emit(n);
      i += 2;
      continue;
    }
    if (n === '~') {
      emit(' ');
      i += 2;
      continue;
    }
    if (n === '*') {
      // An optional destination: only the HTML tags are wanted.
      const m = /^\\\*\\(\w+)/.exec(s.slice(i, i + 40));
      flush();
      if (m && /^htmltag\d*$/.test(m[1])) {
        st.html = true;
        st.skip = false;
        i += 2 + m[1].length + 1;
        const d = /^(-?\d+)?/.exec(s.slice(i))!;
        i += d[0].length;
        if (s[i] === ' ') i++;
        continue;
      }
      st.skip = true;
      i += 2;
      continue;
    }
    if (n === '\r' || n === '\n') {
      emit('\r\n');
      i += 2;
      continue;
    }
    const m = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(s.slice(i, i + 40));
    if (!m) {
      i += 2;
      continue;
    }
    i += m[0].length;
    const w = m[1];
    const arg = m[2] == null ? null : Number(m[2]);
    if (pending > 0 && !(w === 'u' || w === 'uc')) {
      pending--;
      continue;
    }
    if (SKIP.has(w)) {
      flush();
      if (w === 'fonttbl') st.fonttbl = true;
      else st.skip = true;
      continue;
    }
    if (w === 'ansicpg' && arg !== null) ansiCp = arg;
    else if (w === 'htmlrtf') {
      flush();
      st.sup = arg !== 0;
    } else if (w === 'uc') st.uc = arg ?? 1;
    else if (w === 'u' && arg !== null) {
      emit(String.fromCharCode(arg < 0 ? arg + 65536 : arg));
      pending = st.uc;
    } else if (w === 'f' && arg !== null) {
      flush();
      if (st.fonttbl) st.fontDef = arg;
      else st.font = arg;
    } else if (w === 'fcharset' && st.fonttbl && st.fontDef >= 0 && arg !== null && CHARSET_CP[arg]) fonts.set(st.fontDef, CHARSET_CP[arg]);
    else if (w === 'cpg' && st.fonttbl && st.fontDef >= 0 && arg) fonts.set(st.fontDef, arg);
    else if (SPECIAL[w] && !st.fonttbl) emit(SPECIAL[w]);
  }
  flush();
  return out;
}
