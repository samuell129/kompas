// Folders in Personal (owner 20 Dec 2026, docs/mockups/folders.png): you make them, each with a name, a
// colour and a Private switch. The list lives in the shared settings (personalFolders); a plain
// folder's notes are ordinary notes with `folder: <id>` in their header, a private folder's notes are
// encrypted files in private/ (src/private). Pure functions; the screens use them.
import { cleanTags } from '../notes/noteTags';

export interface PersonalFolder {
  id: string;
  name: string;
  color: string;
  private: boolean;
  /** Its starting tag chips (+ Tags for this folder); absent = the defaults (Growth's). */
  tags?: string[];
}

/** Folder colours, readable on light and dark walls. */
export const FOLDER_COLORS: readonly string[] = ['#FFCC00', '#FF6B8A', '#30B0C7', '#34C759', '#5E5CE6', '#FF9F0A', '#AF52DE', '#8E8E93'];

/** The owner's starting folders (20 Dec); ID, Important and Conversations private. */
export const DEFAULT_FOLDERS: readonly PersonalFolder[] = [
  { id: 'growth', name: 'Growth', color: '#FFCC00', private: false },
  { id: 'important', name: 'Important', color: '#FF9F0A', private: true },
  { id: 'wishes', name: 'Wishes', color: '#FF6B8A', private: false },
  { id: 'conversations', name: 'Conversations', color: '#30B0C7', private: true },
  { id: 'thoughts', name: 'Thoughts', color: '#5E5CE6', private: false },
  { id: 'id', name: 'ID', color: '#8E8E93', private: true },
];

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The folders as saved; broken entries are left out; anything but a list gives the starting folders. */
/** Which area a folder list belongs to: Personal's starts with the owner's folders, Work's starts empty (21 Dec). */
export type FolderArea = 'personal' | 'work';
export const FOLDER_LIST = { personal: 'personalFolders', work: 'workFolders' } as const;

export function readFolders(v: unknown, fallback: readonly PersonalFolder[] = DEFAULT_FOLDERS): PersonalFolder[] {
  if (!Array.isArray(v)) return [...fallback];
  return v
    .filter((f): f is Record<string, unknown> => isObj(f) && typeof f.id === 'string' && f.id !== '' && typeof f.name === 'string')
    .map((f) => ({
      id: f.id as string,
      name: f.name as string,
      color: typeof f.color === 'string' ? f.color : FOLDER_COLORS[0],
      private: f.private === true,
      ...(Array.isArray(f.tags) ? { tags: f.tags.filter((x): x is string => typeof x === 'string') } : {}),
    }));
}

export const folderOf = (list: readonly PersonalFolder[], id: string): PersonalFolder | undefined => list.find((f) => f.id === id);

function idFor(name: string, taken: Set<string>): string {
  const base =
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'folder';
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

/** `prefix`: Work's folders get ids of their own ("work-…"), so their notes never mix with Personal's. */
export function addFolder(list: readonly PersonalFolder[], name: string, color: string, isPrivate: boolean, prefix = ''): PersonalFolder[] {
  const clean = name.trim();
  if (!clean) return [...list];
  return [
    ...list,
    { id: prefix + idFor(clean, new Set(list.map((f) => f.id.slice(prefix.length)))), name: clean, color, private: isPrivate },
  ];
}

const change = (list: readonly PersonalFolder[], id: string, fn: (f: PersonalFolder) => PersonalFolder) =>
  list.map((f) => (f.id === id ? fn(f) : f));

export function renameFolder(list: readonly PersonalFolder[], id: string, name: string): readonly PersonalFolder[] {
  const clean = name.trim();
  return clean ? change(list, id, (f) => ({ ...f, name: clean })) : list;
}

export const setFolderColor = (list: readonly PersonalFolder[], id: string, color: string) => change(list, id, (f) => ({ ...f, color }));

export const setFolderPrivate = (list: readonly PersonalFolder[], id: string, isPrivate: boolean) =>
  change(list, id, (f) => ({ ...f, private: isPrivate }));

/** Moves a folder one place earlier (-1) or later (1); at the end, nothing changes. */
export function moveFolder(list: readonly PersonalFolder[], id: string, by: -1 | 1): readonly PersonalFolder[] {
  const i = list.findIndex((f) => f.id === id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** A folder's own starting tags, cleaned like note tags. */
export const setFolderTags = (list: readonly PersonalFolder[], id: string, tags: string[]) =>
  change(list, id, (f) => ({ ...f, tags: cleanTags(tags) }));

export const removeFolder = (list: readonly PersonalFolder[], id: string) => list.filter((f) => f.id !== id);

/** Tags a folder starts with, shown as chips before any note uses them (owner 20 Dec: Growth's). */
export const STARTING_TAGS: Readonly<Record<string, readonly string[]>> = {
  growth: ['lessons', 'skills', 'reading', 'character'],
};

/** A folder's tag chips: its starting tags first, then every other tag its notes use, A to Z. */
export function folderTags(folder: PersonalFolder, noteTags: string[][]): string[] {
  const start = folder.tags ?? STARTING_TAGS[folder.id] ?? [];
  const used = new Set(noteTags.flat());
  return [...start, ...[...used].filter((x) => !start.includes(x)).sort((a, b) => a.localeCompare(b))];
}
