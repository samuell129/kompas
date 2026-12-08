// Known types plus any other string a file carries (day, settings, task…): an unknown type is kept, never turned into 'note'.
export type NoteType = 'note' | 'idea' | 'day' | 'settings' | (string & {});

export interface ParsedNote {
  id: string | null;
  type: NoteType;
  created: string | null;
  updated: string | null;
  tags: string[];
  extra: Record<string, unknown>;
  body: string;
  hadFrontmatter: boolean;
}

export interface FileRecord {
  localId: string; // ulid, local only
  driveItemId: string | null;
  path: string; // 'notes/shopping-list.md'
  content: string; // full file text
  baseContent: string | null; // last synced text
  remoteETag: string | null;
  remoteCTag: string | null;
  dirty: boolean;
  pendingRename: string | null;
  deleted: boolean;
}
