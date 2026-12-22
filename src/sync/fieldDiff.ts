// What differs between a file and its conflict copy, field by field. A day or settings conflict
// lives in the fields, not the body, so the Conflicts screen shows these to choose by.
import { clashedFields, CONFLICT_FIELDS } from '../model/conflictFields';
import { VAULT_FIELDS } from '../model/keepVaults';
import { splitFrontmatter } from '../model/note';

const SKIP = new Set(['id', 'created', 'updated', 'conflictOf', CONFLICT_FIELDS, ...VAULT_FIELDS]);

export interface FieldChange {
  key: string;
  current: unknown;
  copy: unknown;
}

/** Frontmatter fields whose values differ (id, created, updated and conflictOf left out); of a copy that says what
 *  clashed, only those. */
export function fieldDiff(current: string, copy: string): FieldChange[] {
  const a = splitFrontmatter(current)?.fields ?? {};
  const b = splitFrontmatter(copy)?.fields ?? {};
  const only = clashedFields(b);
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !SKIP.has(k) && (!only || only.includes(k)));
  return keys.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) => ({ key: k, current: a[k], copy: b[k] }));
}

/** "weight: 80", "sleep: —" for a missing field; lists and objects as JSON. */
export function fieldLine(key: string, value: unknown): string {
  if (value === undefined || value === null) return `${key}: —`;
  return `${key}: ${typeof value === 'object' ? JSON.stringify(value) : String(value)}`;
}
