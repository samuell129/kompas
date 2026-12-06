export type NoteType = 'note' | 'idea';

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
