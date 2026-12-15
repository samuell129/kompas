// The list of files on a task or project: keyed fields `file-<key>: { name, path, size, added }`, one
// object each, so two devices adding files at once merge (spec 5.3). The files themselves are in
// OneDrive under files/tasks/<id>/ or files/projects/<id>/ (filesClient.ts).
import type { RecordFields } from '../records/records';

export interface Attachment {
  key: string;
  name: string;
  path: string;
  size: number;
  added: string;
}
export type FileKind = 'pdf' | 'image' | 'email' | 'other';
export type OpenWay = 'tab' | 'onedrive' | 'download';

const PREFIX = 'file-';

export function filesOf(f: RecordFields): Attachment[] {
  return Object.keys(f)
    .filter((k) => k.startsWith(PREFIX))
    .flatMap((k) => {
      const v = f[k] as Record<string, unknown> | null;
      if (!v || typeof v !== 'object' || typeof v.path !== 'string' || !v.path) return [];
      return [
        {
          key: k.slice(PREFIX.length),
          name: String(v.name ?? v.path.split('/').pop()),
          path: v.path,
          size: Number(v.size) || 0,
          added: String(v.added ?? ''),
        },
      ];
    })
    .sort((a, b) => a.added.localeCompare(b.added) || a.name.localeCompare(b.name));
}

export function withFile(f: RecordFields, a: Attachment): RecordFields {
  return { ...f, [PREFIX + a.key]: { name: a.name, path: a.path, size: a.size, added: a.added } };
}

export function withoutFile(f: RecordFields, key: string): RecordFields {
  const next = { ...f };
  delete next[PREFIX + key];
  return next;
}

export const filesFolder = (folder: 'tasks' | 'projects', id: string) => `files/${folder}/${id}`;

const ext = (name: string) => name.toLowerCase().split('.').pop() ?? '';

export function fileKind(name: string): FileKind {
  const e = ext(name);
  if (e === 'pdf') return 'pdf';
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif'].includes(e)) return 'image';
  if (['msg', 'eml'].includes(e)) return 'email';
  return 'other';
}

export function sizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Browsers show PDFs and pictures; only Safari shows HEIC; no browser shows Outlook's .msg. */
export function openWay(name: string, where: { web: boolean; ios: boolean }): OpenWay {
  if (!where.web) return 'onedrive';
  const kind = fileKind(name);
  const heic = ['heic', 'heif'].includes(ext(name));
  if (kind === 'pdf' || (kind === 'image' && (!heic || where.ios))) return 'tab';
  // Everything else (HEIC on the PC, Outlook's .msg, Office files) opens at once in OneDrive's viewer;
  // a download is only from the file's menu (owner, 2026-12-15: "open straight away, not download").
  return 'onedrive';
}
