// Search over a section's notes (plan 2026-12-16-health-sections): titles and text, case and accents
// ignored, every word must be found. Runs on the device over the notes already loaded.

/** Lower case without accents, one character for each character (so positions stay the same). */
export function fold(s: string): string {
  let out = '';
  for (const c of s) {
    const f = c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    out += f.length === 1 ? f : c.toLowerCase().slice(0, 1) || c;
  }
  return out;
}

const words = (query: string) => fold(query).split(/\s+/).filter(Boolean);

/** The body's lines after the title, without markdown marks at the start or ** and _. */
function textLines(body: string): string[] {
  const lines = body.split(/\r?\n/).map((l) => l.trim());
  const first = lines.findIndex(Boolean);
  return lines
    .slice(first + 1)
    .map((l) =>
      l
        .replace(/^(#+|[-*+]|\d+\.|>)\s+/, '')
        .replace(/\*\*|__/g, '')
        .trim(),
    )
    .filter(Boolean);
}

/** The first line of text under the title ('' when there is none). */
export const previewLine = (body: string): string => textLines(body)[0] ?? '';

const BEFORE = 30;
const AFTER = 60;

/** Null when some word is missing; else the line to show under the title. */
export function matchNote(title: string, body: string, query: string): { snippet: string } | null {
  const ws = words(query);
  const text = textLines(body).join(' ');
  const hay = fold(`${title} ${text}`);
  if (!ws.every((w) => hay.includes(w))) return null;
  const folded = fold(text);
  const at = ws.map((w) => folded.indexOf(w)).filter((i) => i >= 0);
  if (!at.length) return { snippet: previewLine(body) };
  const hit = Math.min(...at);
  const from = Math.max(0, hit - BEFORE);
  const to = Math.min(text.length, hit + AFTER);
  return { snippet: `${from > 0 ? '…' : ''}${text.slice(from, to).trim()}${to < text.length ? '…' : ''}` };
}

/** The text in pieces, the query's words marked as hits. */
export function highlight(text: string, query: string): { text: string; hit: boolean }[] {
  const ws = words(query);
  if (!ws.length) return [{ text, hit: false }];
  const f = fold(text);
  const marks = new Array<boolean>(text.length).fill(false);
  for (const w of ws) {
    for (let i = f.indexOf(w); i >= 0; i = f.indexOf(w, i + 1)) marks.fill(true, i, i + w.length);
  }
  const parts: { text: string; hit: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = parts[parts.length - 1];
    if (last && last.hit === marks[i]) last.text += text[i];
    else parts.push({ text: text[i], hit: marks[i] });
  }
  return parts;
}
