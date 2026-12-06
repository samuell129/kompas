import type { FileRecord } from '../model/types';
import { extractTitle, parseNote } from '../model/note';

export function noteTitle(r: FileRecord): string {
  return extractTitle(parseNote(r.content).body) || 'Untitled';
}

export function timeAgo(iso: string | null, now = Date.now()): string {
  if (!iso) return '';
  const s = Math.max(0, Math.floor((now - Date.parse(iso)) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}
