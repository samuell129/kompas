// Your own sections inside a Health & Fitness section (plan 2026-12-16-health-sections). The list lives
// in the synced settings file under `noteGroups`, keyed "<collection>/<section>", in your order; a note
// names its section in its `group` field. A note whose group is missing or unknown is "Not in a section".
import { newUlid } from '../model/note';
import type { SharedSettings } from '../settings/sharedSettings';

export interface NoteGroup {
  id: string;
  name: string;
}
export type NoteGroups = Record<string, NoteGroup[]>;

export const groupKey = (collection: string, section: string) => `${collection}/${section}`;
export const groupsOf = (s: SharedSettings, key: string): NoteGroup[] => s.noteGroups[key] ?? [];
/** A short id: renaming a section never touches its notes. */
export const newGroupId = () => newUlid().slice(-8).toLowerCase();

export function addGroup(all: NoteGroups, key: string, name: string, id: string): NoteGroups {
  const n = name.trim();
  if (!n) return all;
  return { ...all, [key]: [...(all[key] ?? []), { id, name: n }] };
}

export function renameGroup(all: NoteGroups, key: string, id: string, name: string): NoteGroups {
  const n = name.trim();
  if (!n) return all;
  return { ...all, [key]: (all[key] ?? []).map((g) => (g.id === id ? { ...g, name: n } : g)) };
}

/** Swaps the section with the one above (-1) or below (1); at an end nothing changes. */
export function moveGroup(all: NoteGroups, key: string, id: string, by: -1 | 1): NoteGroups {
  const list = [...(all[key] ?? [])];
  const i = list.findIndex((g) => g.id === id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= list.length) return all;
  [list[i], list[j]] = [list[j], list[i]];
  return { ...all, [key]: list };
}

export function deleteGroup(all: NoteGroups, key: string, id: string): NoteGroups {
  return { ...all, [key]: (all[key] ?? []).filter((g) => g.id !== id) };
}
