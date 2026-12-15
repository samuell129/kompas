// Reading an e-mail (.msg from Outlook, .eml from other mail apps) in the browser, for the file viewer.
// After obsidian_glass's file-system (mail-read.js). Bytes in, plain values out; the HTML is cleaned by
// the viewer (DOMPurify) and shown in a sandboxed frame without scripts.
import { decompressRTF } from '@kenjiuno/decompressrtf';
import MsgReader from '@kenjiuno/msgreader';
import PostalMime from 'postal-mime';
import { rtfToHtml } from './rtfHtml';

export { rtfToHtml };

export interface MailAttachment {
  name: string;
  size: number;
  content: Uint8Array;
}
export interface Mail {
  subject: string;
  from: string;
  to: string[];
  cc: string[];
  date: Date | null;
  /** The message's HTML (pictures sent with it turned into data: addresses), not yet cleaned. */
  html: string;
  /** The plain text, when there is no HTML. */
  text: string;
  attachments: MailAttachment[];
}

interface Person {
  name: string;
  email: string;
}
interface Raw {
  subject: string;
  from: Person;
  to: Person[];
  cc: Person[];
  date: Date | null;
  html: string;
  text: string;
  attachments: { name: string; content: Uint8Array; cid: string }[];
}

const person = (name?: unknown, email?: unknown): Person => ({ name: String(name ?? '').trim(), email: String(email ?? '').trim() });
const fmt = (p: Person) => (p.name && p.email && p.name !== p.email ? `${p.name} <${p.email}>` : p.name || p.email);
const u8 = (b: ArrayBuffer | Uint8Array | ArrayLike<number>) => (b instanceof Uint8Array ? b : new Uint8Array(b as ArrayBuffer));

function decodeBytes(b: unknown): string {
  if (!b) return '';
  if (typeof b === 'string') return b;
  const t = new TextDecoder('utf-8').decode(u8(b as Uint8Array));
  return t.includes('�') ? new TextDecoder('windows-1250').decode(u8(b as Uint8Array)) : t;
}

function base64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

function readMsg(buf: ArrayBuffer): Raw {
  const r = new MsgReader(buf);
  const d = r.getFileData() as any;
  if (!d || d.error)
    throw new Error(`This Outlook message can't be read${d?.error ? ` (${d.error})` : ''}. It may be signed or encrypted.`);
  let html: string = d.bodyHtml || (d.html ? decodeBytes(d.html) : '');
  let text: string = d.body || '';
  if (!html && d.compressedRtf) {
    try {
      const out = rtfToHtml(Uint8Array.from(decompressRTF(Array.from(d.compressedRtf as Uint8Array))));
      if (out) html = out;
    } catch {
      // the plain text stays
    }
  }
  const rec = (t: string) =>
    ((d.recipients || []) as any[]).filter((x) => (x.recipType || 'to') === t).map((x) => person(x.name, x.smtpAddress || x.email));
  const when = d.messageDeliveryTime || d.clientSubmitTime || d.creationTime || '';
  const attachments = ((d.attachments || []) as any[])
    .map((a) => {
      try {
        const x = r.getAttachment(a) as any;
        return {
          name: String(x.fileName || a.fileName || a.fileNameShort || 'attachment'),
          content: u8(x.content),
          cid: String(a.pidContentId || ''),
        };
      } catch {
        return null;
      }
    })
    .filter((a): a is Raw['attachments'][number] => a !== null);
  if (!html && !text) text = '';
  return {
    subject: d.subject || '',
    from: person(d.senderName, d.senderSmtpAddress || d.senderEmail),
    to: rec('to'),
    cc: rec('cc'),
    date: when ? new Date(when) : null,
    html,
    text,
    attachments,
  };
}

async function readEml(buf: ArrayBuffer): Promise<Raw> {
  const e: any = await PostalMime.parse(buf);
  const list = (v: unknown) => ([] as any[]).concat(v || []).map((x) => person(x.name, x.address));
  return {
    subject: e.subject || '',
    from: person(e.from?.name, e.from?.address),
    to: list(e.to),
    cc: list(e.cc),
    date: e.date ? new Date(e.date) : null,
    html: e.html || '',
    text: e.text || '',
    attachments: ((e.attachments || []) as any[]).map((a) => ({
      name: String(a.filename || 'attachment'),
      content: typeof a.content === 'string' ? new TextEncoder().encode(a.content) : u8(a.content),
      cid: String(a.contentId || '').replace(/^<|>$/g, ''),
    })),
  };
}

const PICTURE: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
};
const extOf = (n: string) => (n.split('.').pop() || '').toLowerCase();

export async function readMail(name: string, buf: ArrayBuffer): Promise<Mail> {
  const m = /\.eml$/i.test(name) ? await readEml(buf) : readMsg(buf);
  // Pictures sent inside the message (cid:) are shown from data: addresses and left off the attachment list.
  const inline = new Map(
    m.attachments
      .filter((a) => a.cid && PICTURE[extOf(a.name)])
      .map((a) => [a.cid, `data:${PICTURE[extOf(a.name)]};base64,${base64(a.content)}`]),
  );
  let html = m.html;
  for (const [cid, uri] of inline) html = html.split(`cid:${cid}`).join(uri);
  return {
    subject: m.subject,
    from: fmt(m.from),
    to: m.to.map(fmt),
    cc: m.cc.map(fmt),
    date: m.date && !isNaN(m.date.getTime()) ? m.date : null,
    html,
    text: html ? '' : m.text,
    attachments: m.attachments
      .filter((a) => !(a.cid && inline.has(a.cid) && html.includes(inline.get(a.cid)!)))
      .map((a) => ({ name: a.name, size: a.content.length, content: a.content })),
  };
}

/** Pictures from the internet can tell the sender the mail was read, so they stay off until asked for. */
export const hasRemoteImages = (html: string) =>
  /<img\b[^>]*\bsrc\s*=\s*["']?\s*(https?:)?\/\//i.test(html) || /url\(\s*["']?\s*(https?:)?\/\//i.test(html);

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The page shown in the message's sandboxed frame: no scripts, no network but (if allowed) pictures. */
export function mailDocument(cleanHtml: string, text: string, remote: boolean): string {
  const csp = `default-src 'none'; style-src 'unsafe-inline'; img-src data: ${remote ? 'https:' : ''}`.trim() + `; font-src data:`;
  const body = cleanHtml || `<pre style="white-space:pre-wrap;font:inherit">${escape(text)}</pre>`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><base target="_blank"><style>body{font:14px/1.5 -apple-system,"Segoe UI",sans-serif;color:#1d1d1f;background:#fff;margin:16px;word-wrap:break-word}img{max-width:100%;height:auto}table{max-width:100%}a{color:#0a64d8}</style></head><body>${body}</body></html>`;
}
