// Note templates (stage 13): ready outlines a new note can start with. Each is a file in templates/ whose
// first line is its name, edited in the ordinary note editor. Until the owner saves, changes or deletes
// one, the four starters below stand in; then they are written as files too (`templatesOwn` in the settings).
import type { IndexEntry } from '../data/fileIndex';
import { slugify, uniqueName } from '../model/naming';
import { extractTitle, newUlid, parseNote, serializeNote } from '../model/note';
import type { FileRecord } from '../model/types';
import type { Store } from '../store/types';
import { withStoreLock } from '../store/lock';

export const TEMPLATES_FOLDER = 'templates';

export interface NoteTemplate {
  /** The file name without .md, the same on every device. */
  key: string;
  /** None for a starter that is not a file yet. */
  localId?: string;
  name: string;
  body: string;
  tags: string[];
}

const starter = (key: string, name: string, parts: [string, string][]): NoteTemplate => ({
  key,
  name,
  tags: [],
  body: `# ${name}\n\n${parts.map(([head, text]) => `## ${head}\n\n${text}`).join('\n\n')}\n`,
});
export const STARTERS: readonly NoteTemplate[] = [
  starter('meeting', 'Meeting', [
    ['Who was there', '- '],
    ['What we decided', '- '],
    ['What to do next', '- [ ] '],
  ]),
  starter('bible-study', 'Bible study', [
    ['Passage', ''],
    ['What it says', '- '],
    ['What I do with it', '- [ ] '],
  ]),
  starter('trip', 'Trip', [
    ['Dates', ''],
    ['Where to stay', '- '],
    ['Packing list', '- [ ] '],
  ]),
  starter('book-notes', 'Book notes', [
    ['Main ideas', '- '],
    ['Quotes', '> '],
    ['What to try', '- [ ] '],
  ]),
];

const DAY = / \d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)( \d{4})?$/;

/** A template's name: its title, without the day a note got when it was made from one. */
export const templateName = (body: string): string => extractTitle(body).replace(DAY, '').trim() || 'Untitled';

/** The text with this title on its first written line. */
function titled(body: string, title: string): string {
  const lines = body.split('\n');
  const i = lines.findIndex((l) => l.trim());
  if (i < 0) return body;
  return [...lines.slice(0, i), `# ${title}`, ...lines.slice(i + 1)].join('\n');
}

/** The text of a new note made from it: "Meeting 22 Dec" and the outline. */
export const fromTemplate = (tpl: Pick<NoteTemplate, 'body'>, now: Date): string =>
  titled(tpl.body, `${templateName(tpl.body)} ${now.getDate()} ${now.toLocaleDateString('en-GB', { month: 'short' })}`);

const orderOf = (v: unknown) => (typeof v === 'number' ? v : Number.MAX_SAFE_INTEGER);
const keyOf = (path: string) => path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/i, '');

/** The templates as the lists show them; `own`: the owner has a list of their own (it may be empty). */
export function templatesOf(entries: IndexEntry[], own: boolean): NoteTemplate[] {
  const live = entries.filter((e) => e.fields.conflictOf == null);
  if (!live.length) return own ? [] : [...STARTERS];
  return [...live]
    .sort((a, b) => orderOf(a.fields.order) - orderOf(b.fields.order) || a.path.localeCompare(b.path))
    .map((e) => ({
      key: keyOf(e.path),
      localId: e.localId,
      name: templateName(e.body),
      body: e.body,
      tags: Array.isArray(e.fields.tags) ? e.fields.tags.map(String) : [],
    }));
}

/** The same on every device, so two that start their list offline make the same files. */
const STARTED = '2026-12-22T00:00:00.000Z';

export function createTemplates(store: Store, now: () => Date = () => new Date()) {
  const locked = <T>(fn: () => Promise<T>) => withStoreLock(store, fn);
  const all = async () => (await store.getAll()).filter((r) => !r.deleted);
  const mine = async () => (await all()).filter((r) => r.path.toLowerCase().startsWith(`${TEMPLATES_FOLDER}/`));

  const file = (path: string, body: string, tags: string[], order: number, iso: string, id: string | null = null): FileRecord => ({
    localId: newUlid(),
    driveItemId: null,
    path,
    content: serializeNote({ id, type: 'template', created: iso, updated: iso, tags, extra: { order }, body, hadFrontmatter: true }),
    baseContent: null,
    remoteETag: null,
    remoteCTag: null,
    dirty: true,
    pendingRename: null,
    deleted: false,
  });

  // Only onto an empty folder: a starter the owner deleted never comes back.
  async function startUnlocked(): Promise<void> {
    if ((await mine()).length) return;
    for (const [i, s] of STARTERS.entries())
      await store.put(file(`${TEMPLATES_FOLDER}/${s.key}.md`, s.body, s.tags, i, STARTED, `template-${s.key}`));
  }

  /** A new file after the last one. */
  async function create(name: string, body: string, tags: string[]): Promise<FileRecord> {
    const orders = (await mine()).map((r) => orderOf(parseNote(r.content).extra.order)).filter((n) => n < Number.MAX_SAFE_INTEGER);
    const path = uniqueName(TEMPLATES_FOLDER, slugify(name), new Set((await all()).map((r) => r.path)));
    const made = file(path, body, tags, Math.max(-1, ...orders) + 1, now().toISOString());
    await store.put(made);
    return made;
  }

  return {
    /** Writes the starters as files, once, when the list becomes the owner's. */
    start: (): Promise<void> => locked(startUnlocked),

    /**
     * Saves a note's text as a template: boxes unticked, titled with its name. One with the same name is
     * replaced. Returns what Undo does. `own`: the list is the owner's already, so an empty one stays empty.
     */
    save: (body: string, tags: string[], own = false): Promise<() => Promise<void>> =>
      locked(async () => {
        if (!own) await startUnlocked();
        const name = templateName(body);
        const text = titled(body, name).replace(/^(\s*[-*+] )\[[xX]\]/gm, '$1[ ]');
        const iso = now().toISOString();
        const have = await mine();
        const same = have.find((r) => templateName(parseNote(r.content).body).toLowerCase() === name.toLowerCase());
        if (same) {
          const p = parseNote(same.content);
          await store.put({ ...same, content: serializeNote({ ...p, body: text, tags, updated: iso }), dirty: true });
          return () =>
            locked(async () => {
              const r = await store.get(same.localId);
              if (r && !r.deleted) await store.put({ ...r, content: same.content, dirty: true });
            });
        }
        const made = await create(name, text, tags);
        return () =>
          locked(async () => {
            const r = await store.get(made.localId);
            if (!r || r.deleted) return;
            if (r.driveItemId === null) await store.remove(r.localId);
            else await store.put({ ...r, deleted: true });
          });
      }),

    /** A new template to write: "New template", or "New template 2" when there is one already. */
    add: (): Promise<FileRecord> =>
      locked(async () => {
        const names = new Set((await mine()).map((r) => templateName(parseNote(r.content).body)));
        let name = 'New template';
        for (let n = 2; names.has(name); n++) name = `New template ${n}`;
        return create(name, `# ${name}\n\n`, []);
      }),

    /** The templates in this order. */
    reorder: (localIds: string[]): Promise<void> =>
      locked(async () => {
        for (const [i, id] of localIds.entries()) {
          const r = await store.get(id);
          if (!r || r.deleted) continue;
          const p = parseNote(r.content);
          if (p.extra.order === i) continue;
          p.extra.order = i;
          p.updated = now().toISOString();
          await store.put({ ...r, content: serializeNote(p), dirty: true });
        }
      }),

    /** The file of a template by its key (a starter has one after `start`). */
    find: async (key: string): Promise<FileRecord | undefined> => (await mine()).find((r) => keyOf(r.path) === key),
  };
}
