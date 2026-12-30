import { SectionPicker } from './SectionPicker';
import { usePageHide } from '../ui/usePageHide';
import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { InputAccessoryView, Linking, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { usePane, useWindowSize } from '../ui/useWindowSize';
import { Pressable } from '../ui/Pressable';
import { router, Stack, useFocusEffect, type Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { NO_OUTLINE, Segmented } from '../ui/controls';
import { copyAndTell } from '../ui/CopyButton';
import { extractTitle, parseNote } from '../model/note';
import { OnCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { usePageActions } from '../ui/pageActions';
import { useNoteRecord, useNotesService } from './useNotes';
import { useInPrivate, useNotesStore } from './NotesContext';
import { removeWithUndo } from '../records/removeWithUndo';
import { LinkedFrom } from './LinkedFrom';
import { NoteAside, SIDE_MIN } from './NoteAside';
import { linkChoices, LinkPicker } from './LinkPicker';
import { useNoteIndex, type IndexedNote } from './noteIndex';
import { insertLink, linkQuery, retitleLinks } from './noteLinks';
import { TagRow } from './TagRow';
import * as Clipboard from 'expo-clipboard';
import { HEALTH_SECTIONS } from '../fitness/healthSections';
import type { FileRecord } from '../model/types';
import { fullPath, isReadOnly, openInFileExplorer, setReadOnly } from './noteFile';
import { NoteProperties } from './NoteProperties';
import { colorsAt } from './noteColors';
import { FormatMenu, runCommand, type FormatCmd } from './FormatMenu';
import { FormatBar, wantsKeyboard, type BarPanel, type BarState } from './FormatBar';
import { FormatRow } from './FormatRow';
import { applyToField, listenForFormatting, revealCursor } from './formatField';
import { isPhoneLike, useKeyboardInset } from '../ui/keyboardInset';
import { useWebAppInsets } from '../ui/webAppInsets';
import { RichEditor } from './rich/richEditorLoader';
import type { RichMenu, RichRef } from './rich/RichEditor';
import { apply, lineStyleAt, marksOn, type Edit, type Sel } from './mdFormat';
import { offerUndo, saveOrTell, tellFailed } from '../ui/notice';
import { TemplateChips } from './TemplateChips';
import { cleanTags } from './noteTags';
import { fromTemplate, templateName, type NoteTemplate } from './templates';
import { useTemplates } from './useTemplates';
import { shrink } from '../ui/press';
import { NOT_PRINTED, usePaper } from '../ui/paper';

const FORMAT_BAR_ID = 'note-format';

const SAVE_DELAY = 500;
const RENAME_DELAY = 5000;

/** A file that is not a note (a reflection) edited in this same editor: its own head stands in place of
 *  the section and tags, its tools beside Rich text | Markdown, and it is not moved among the notes. */
export interface EditorPage {
  what: string;
  head: (x: { viewOnly: boolean; onDelete: () => void }) => ReactNode;
  tools?: ReactNode;
  textSize?: number;
}

/**
 * `onLocalIdChange` is called when the open note was removed by sync while being edited and the
 * editor's text was re-created as a new note: the parent should point its route param /
 * selection at the new id. The editor switches to the new id by itself either way.
 * `onDeleted` (when given, a Delete button is shown) is called after the user deleted the note:
 * the parent should close the editor (clear the selection / go back).
 * `toolbarInHeader`: on a pushed screen, Edit/Preview and Delete go into the navigation header (right side);
 * otherwise (the PC's split view, tests) they are a row at the top of the editor.
 * `onOpenNote` opens a linked note (Preview links, Linked from); by default it goes to /note/<id>.
 */
export function NoteEditor({
  localId: propId,
  onLocalIdChange,
  onDeleted,
  toolbarInHeader = false,
  onOpenNote,
  page,
}: {
  localId: string;
  onLocalIdChange?: (id: string) => void;
  onDeleted?: () => void;
  toolbarInHeader?: boolean;
  onOpenNote?: (localId: string) => void;
  page?: EditorPage;
}) {
  const [moved, setMoved] = useState<{ from: string; to: string } | null>(null);
  const localId = moved && moved.from === propId ? moved.to : propId;
  const rec = useNoteRecord(localId);
  const t = useTheme();
  const propIdRef = useRef(propId);
  useLayoutEffect(() => {
    propIdRef.current = propId;
  });
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const onRecreated = useCallback(
    (to: string) => {
      // A late callback (after unmount or after the editor moved to another note) is ignored.
      if (!mounted.current || propIdRef.current !== propId) return;
      setMoved({ from: propId, to });
      onLocalIdChange?.(to);
    },
    [propId, onLocalIdChange],
  );
  if (rec === undefined || (rec && rec.localId !== localId)) return <View style={{ flex: 1, backgroundColor: t.paper }} />;
  if (rec === null) {
    return (
      <View style={[styles.center, { backgroundColor: t.paper }]}>
        <Text style={{ color: t.mute }}>Note not found</Text>
      </View>
    );
  }
  // key: remount (fresh local state) when a different note is selected
  return (
    <OnCard>
      <Editor
        key={localId}
        localId={localId}
        initialBody={parseNote(rec.content).body}
        content={rec.content}
        record={rec}
        onRecreated={onRecreated}
        onDeleted={onDeleted}
        toolbarInHeader={toolbarInHeader}
        page={page}
        onOpenNote={onOpenNote ?? ((id) => router.push(`/note/${id}` as Href))}
      />
    </OnCard>
  );
}

const PageHead = ({ head, ...x }: { head: EditorPage['head'] } & Parameters<EditorPage['head']>[0]) => <>{head(x)}</>;

// Rich text: the note as it looks, typed in directly (option C, owner 18 Dec). Markdown: the file itself.
const MODES = [
  { value: 'rich', label: 'Rich text' },
  { value: 'markdown', label: 'Markdown' },
] as const;

const REVEAL_DELAY = 120;
const BAR_ONLY = 64; // the format bar without a panel
const NO_FORMAT: BarState = { lineStyle: 'body', marks: [], colors: { text: null, highlight: null }, empty: true };

const CONFLICT_NOTICE = 'Changed on another device — your version was saved as a copy';

function Editor({
  localId,
  initialBody,
  content,
  onRecreated,
  onDeleted,
  toolbarInHeader,
  onOpenNote,
  record,
  page,
}: {
  localId: string;
  initialBody: string;
  content: string; // the record's current stored content; changes when sync rewrites it
  onRecreated: (id: string) => void;
  onDeleted?: () => void;
  toolbarInHeader: boolean;
  onOpenNote: (localId: string) => void;
  record: FileRecord;
  page?: EditorPage;
}) {
  const what = page?.what ?? 'note';
  const service = useNotesService();
  const store = useNotesStore();
  const t = useTheme();
  const [body, setBody] = useState(initialBody);
  const [mode, setMode] = useState<'rich' | 'markdown'>('rich');
  const [docKey, setDocKey] = useState(0); // bumped when the text changes elsewhere: the rich editor reads it again
  const [saveFailed, setSaveFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const idRef = useRef(localId); // moves to the re-created note's id after 'recreated'
  const bodyRef = useRef(initialBody);
  const baseBodyRef = useRef(initialBody); // body last loaded from / saved to the store
  const pendingSave = useRef(false);
  const saving = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const renameTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onRecreatedRef = useRef(onRecreated); // a ref so flush/rename identities stay stable
  useLayoutEffect(() => {
    onRecreatedRef.current = onRecreated;
  });
  // Set when the user deletes the note: from then on nothing is saved, renamed or re-created
  // (the 'recreated' path is only for deletions made by sync, never for this one).
  const deleted = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const show = useCallback((next: string) => {
    bodyRef.current = next;
    baseBodyRef.current = next;
    if (alive.current) {
      setBody(next);
      setDocKey((k) => k + 1);
    }
  }, []);

  // Adopt the stored body when nothing typed is pending (so the cursor never jumps while typing).
  const refresh = useCallback(async () => {
    if (pendingSave.current || saving.current) return;
    const r = await store.get(idRef.current);
    if (!r || r.deleted || pendingSave.current || saving.current) return;
    const stored = parseNote(r.content).body;
    if (stored !== bodyRef.current) show(stored);
    else baseBodyRef.current = stored;
  }, [store, show]);

  // Always the latest flushOnce (set after each render), so `flush` keeps a stable identity.
  const flushOnceRef = useRef<() => Promise<void>>(async () => undefined);
  const flushChain = useRef<Promise<void>>(Promise.resolve());
  // Flushes run one after another, so a flush requested during a save waits for it.
  const flush = useCallback((): Promise<void> => {
    const run = flushChain.current.catch(() => undefined).then(() => flushOnceRef.current());
    flushChain.current = run;
    return run;
  }, []);

  const flushOnce = async (): Promise<void> => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    if (deleted.current) pendingSave.current = false;
    if (!pendingSave.current) return;
    pendingSave.current = false;
    saving.current = true;
    const sent = bodyRef.current;
    try {
      const res = await service.saveBody(idRef.current, sent, baseBodyRef.current);
      if (alive.current) setSaveFailed(false);
      if (res.kind === 'saved') {
        baseBodyRef.current = sent;
      } else if (res.kind === 'recreated') {
        idRef.current = res.localId;
        baseBodyRef.current = sent;
        onRecreatedRef.current(res.localId);
      } else {
        const r = await store.get(idRef.current);
        // Keystrokes typed while saving also belong to the copy, never to the original.
        let copied = sent;
        while (bodyRef.current !== copied) {
          const next = bodyRef.current;
          await service.saveBody(res.copyLocalId, next, copied);
          copied = next;
        }
        pendingSave.current = false;
        if (saveTimer.current) clearTimeout(saveTimer.current);
        saveTimer.current = null;
        if (r && !r.deleted) show(parseNote(r.content).body);
        if (alive.current) setNotice(CONFLICT_NOTICE);
      }
    } catch (e) {
      pendingSave.current = true; // keep it pending so a later flush retries
      if (alive.current) setSaveFailed(true);
      console.warn('Saving note failed', e);
      throw e;
    } finally {
      saving.current = false;
    }
    if (pendingSave.current) {
      // typed while saving: save again soon
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        flush().catch(() => undefined);
      }, SAVE_DELAY);
    } else {
      await refresh(); // a sync write may have landed while we were saving
    }
  };
  useLayoutEffect(() => {
    flushOnceRef.current = flushOnce;
  });

  // The stored record changed (sync download / conflict resolution, or our own save).
  useEffect(() => {
    refresh().catch(() => undefined);
  }, [content, refresh]);

  const rename = useCallback(async () => {
    if (renameTimer.current) clearTimeout(renameTimer.current);
    renameTimer.current = null;
    await flush(); // save before renaming
    if (deleted.current) return;
    await service.applyTitleRename(idRef.current);
  }, [service, flush]);

  // Flush pending keystrokes when the app is backgrounded or the page is hidden/unloaded.
  usePageHide(() => {
    flush().catch(() => undefined);
  });

  // At once, with Undo (8 s, also on the page it goes back to).
  const onDelete = () => {
    void (async () => {
      if (renameTimer.current) clearTimeout(renameTimer.current);
      renameTimer.current = null;
      // Save what was typed first (a save already running finishes), so Undo brings back all of it and,
      // if the delete fails, nothing typed is lost; then block every later save before deleting.
      try {
        await flush();
      } catch {
        return; // not saved, and so not deleted: the editor says "Not saved"
      }
      deleted.current = true;
      pendingSave.current = false;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = null;
      const id = idRef.current;
      if (await removeWithUndo(what, () => service.deleteFile(id), service.restore)) onDeleted?.();
      else deleted.current = false;
    })();
  };

  // --- The note's page menu (⋮, owner 17 Dec). Lock is saved in the note (every device: no typing,
  // tags, moving or deleting); Read only is a viewing choice for this note on this device.
  const head = parseNote(content);
  const locked = head.extra.locked === true;
  const [readOnly, setReadOnlyState] = useState(() => isReadOnly(head.id));
  const viewOnly = locked || readOnly;
  const showRich = mode === 'rich' || viewOnly;
  const [properties, setProperties] = useState(false);
  const setField = (patch: Record<string, unknown>) =>
    void saveOrTell('Note not changed', () => service.setFields(localId, patch), { key: `fields:${localId}` });
  // An ordinary note: not a reflection or a template, and not a private one, whose text must stay in Private.
  const inPrivate = useInPrivate();
  const isNote = !page && !inPrivate && record.path.startsWith('notes/');
  // A private note never goes on paper, a template has nothing to say there.
  const paper = usePaper('content', { on: !inPrivate && (isNote || !!page) });
  const templates = useTemplates();
  const saveAsTemplate = () => {
    const text = bodyRef.current;
    const failed = 'Template not saved';
    void saveOrTell(failed, async () => {
      const undo = await templates.save(text, head.tags);
      offerUndo(`Saved as template: ${templateName(text)}`, () => void saveOrTell(failed, undo));
    });
  };
  const startWith = (tpl: NoteTemplate) => {
    if (bodyRef.current.trim()) return; // typed meanwhile
    onChange(fromTemplate(tpl, new Date()));
    setDocKey((k) => k + 1); // the rich editor reads the text again
    if (tpl.tags.length) {
      const tags = cleanTags([...head.tags, ...tpl.tags]);
      void saveOrTell('Tags not saved', () => service.setTags(idRef.current, tags), { key: `tags:${localId}` });
    }
  };
  const place = head.extra.collection === 'health' && typeof head.extra.section === 'string' ? head.extra.section : 'none';
  const showAs = (m: 'rich' | 'markdown') => {
    setRichQuery(null);
    setTyping(false); // the editor that had the focus goes away
    setPanel(null);
    setMode(m);
  };
  usePageActions(what.charAt(0).toUpperCase() + what.slice(1), [
    ...(viewOnly
      ? []
      : [
          {
            label: 'Rich text',
            icon: ['title', 'textformat'] as [string, string],
            checked: mode === 'rich',
            onPress: () => showAs('rich'),
          },
          {
            label: 'Markdown',
            icon: ['code', 'chevron.left.forwardslash.chevron.right'] as [string, string],
            checked: mode === 'markdown',
            onPress: () => showAs('markdown'),
          },
        ]),
    {
      label: 'Bookmark',
      icon: ['bookmark', 'bookmark'],
      checked: head.extra.bookmark === true,
      onPress: () => setField({ bookmark: head.extra.bookmark === true ? null : true }),
    },
    {
      label: 'Read only',
      icon: ['visibility', 'eye'],
      checked: readOnly,
      onPress: () => {
        void flush().catch(() => undefined);
        setReadOnly(head.id, !readOnly);
        setReadOnlyState(!readOnly);
      },
    },
    {
      label: locked ? 'Unlock editing' : 'Lock editing',
      icon: locked ? ['lock_open', 'lock.open'] : ['lock', 'lock'],
      checked: locked,
      onPress: () => {
        void flush().catch(() => undefined);
        setField({ locked: locked ? null : true });
      },
    },
    ...(locked || page
      ? []
      : [
          {
            label: 'Move to',
            icon: ['drive_file_move', 'folder'] as [string, string],
            options: [
              { value: 'none', label: 'Notes' },
              ...HEALTH_SECTIONS.map((x) => ({ value: x.id as string, label: x.label as string })),
            ],
            value: place,
            onChoose: (v: string) =>
              setField(v === 'none' ? { collection: null, section: null, group: null } : { collection: 'health', section: v, group: null }),
          },
        ]),
    ...(isNote && body.trim()
      ? [
          {
            label: 'Save as template',
            icon: ['dashboard_customize', 'doc.badge.plus'] as [string, string],
            onPress: () => saveAsTemplate(),
          },
        ]
      : []),
    {
      label: 'Copy path',
      icon: ['content_copy', 'doc.on.doc'],
      onPress: () => void copyAndTell(fullPath(record.path), 'Path copied'),
    },
    {
      label: 'Open in file explorer',
      icon: ['folder_open', 'folder'],
      onPress: () => void openInFileExplorer(record.path).catch((e) => console.warn('Opening the folder failed', e)),
    },
    { label: 'File properties…', icon: ['info', 'info.circle'], onPress: () => setProperties(true) },
    ...(onDeleted && !locked
      ? [{ label: `Delete ${what}`, icon: ['delete', 'trash'] as [string, string], danger: true, onPress: onDelete }]
      : []),
  ]);

  // --- Links between notes: [[ opens a list of notes; picking one puts a link to its id in the text.
  const index = useNoteIndex();
  const [cursor, setCursor] = useState<number | null>(null); // null: at the end (just typed)
  const [selection, setSelection] = useState<{ start: number; end: number } | undefined>(undefined);
  const [dismissed, setDismissed] = useState<number | null>(null); // a [[ closed with Escape
  // The highlighted row, kept per query: typing more starts again at the top.
  const [mark, setMark] = useState({ query: '', at: 0 });
  const richRef = useRef<RichRef>(null);
  const [richQuery, setRichQuery] = useState<string | null>(null); // [[ typed in the rich editor
  const query = showRich ? (richQuery === null ? null : { start: -1, query: richQuery }) : linkQuery(body, cursor ?? body.length);
  const picking = query && (showRich || query.start !== dismissed) ? query : null;
  const choices = picking ? linkChoices(index, picking.query, localId) : [];
  const options = choices.length + (picking?.query.trim() ? 1 : 0);
  const highlight = picking && mark.query === picking.query ? mark.at : 0;

  const putLink = async (at: { start: number; query: string }, get: () => Promise<{ title: string; id: string }>) => {
    const end = at.start + 2 + at.query.length;
    try {
      const { title, id } = await get();
      if (at.start < 0) {
        // Rich text: the editor swaps the typed [[words for the link itself.
        richRef.current?.insertNoteLink(title, id);
        setRichQuery(null);
        return;
      }
      if (bodyRef.current.slice(at.start, end) !== `[[${at.query}`) return; // the text changed meanwhile
      const r = insertLink(bodyRef.current, at.start, end, title, id);
      onChange(r.text);
      setCursor(r.cursor);
      setSelection({ start: r.cursor, end: r.cursor });
      setTimeout(() => setSelection(undefined), 0);
    } catch (e) {
      tellFailed('Link not added', e);
    }
  };
  const pick = (n: IndexedNote) => {
    if (picking) void putLink(picking, async () => ({ title: n.title, id: n.id ?? (await service.ensureId(n.localId)) }));
  };
  const pickNew = (title: string) => {
    if (!picking) return;
    void putLink(picking, async () => {
      // The new note goes where this one lives (a Health section's notes stay together).
      const extra = parseNote(content).extra;
      const place = extra.collection ? { collection: extra.collection, ...(extra.section ? { section: extra.section } : {}) } : {};
      const rec = await service.createNote(place);
      await service.saveBody(rec.localId, `# ${title}`);
      await service.applyTitleRename(rec.localId);
      return { title, id: await service.ensureId(rec.localId) };
    });
  };
  const onKeyPress = (e: { nativeEvent: { key: string }; preventDefault?: () => void }) => {
    if (!picking) return;
    const key = e.nativeEvent.key;
    if (key === 'Escape' && showRich) {
      setRichQuery(null);
      return;
    }
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      e.preventDefault?.();
      if (options) setMark({ query: picking.query, at: (highlight + (key === 'ArrowDown' ? 1 : options - 1)) % options });
    } else if (key === 'Enter' && options) {
      e.preventDefault?.();
      if (highlight < choices.length) pick(choices[highlight]);
      else pickNew(picking.query.trim());
    } else if (key === 'Escape') {
      e.preventDefault?.();
      setDismissed(picking.start);
    }
  };

  // A link to a note opens that note; a web link opens in the browser.
  const byId = new Map(index.filter((n) => n.id).map((n) => [n.id as string, n]));
  const onLink = (url: string) => {
    if (!url.startsWith('note:')) {
      if (/^https?:/i.test(url)) void Linking.openURL(url).catch(() => undefined);
      return;
    }
    const n = byId.get(url.slice(5));
    if (n) onOpenNote(n.localId);
  };
  const [richMenu, setRichMenu] = useState<RichMenu | null>(null);
  const myId = parseNote(content).id;

  const onChange = (next: string) => {
    if (deleted.current) return;
    setCursor(null);
    const titleChanged = extractTitle(next) !== extractTitle(bodyRef.current);
    bodyRef.current = next;
    setBody(next);
    pendingSave.current = true;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      flush().catch(() => undefined); // failure is surfaced via saveFailed
    }, SAVE_DELAY);
    if (titleChanged) {
      if (renameTimer.current) clearTimeout(renameTimer.current);
      renameTimer.current = setTimeout(() => {
        rename().catch(() => undefined);
      }, RENAME_DELAY);
    }
  };

  // Blur (leaving the screen/tab) and unmount: flush the save, then rename.
  useFocusEffect(
    useCallback(
      () => () => {
        rename().catch(() => undefined);
      },
      [rename],
    ),
  );
  useEffect(
    () => () => {
      rename().catch(() => {
        // The save failed and the editor is gone: the notes service keeps trying, so the text is not lost.
        if (!alive.current && pendingSave.current && !deleted.current)
          service.keepSaving(idRef.current, bodyRef.current, baseBodyRef.current);
      });
    },
    [rename, service],
  );

  // --- Formatting (layout A, 17 Dec): right-click menu and Ctrl+B/I/K on the PC, a format row on the phone.
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const selRef = useRef<Sel>({ start: initialBody.length, end: initialBody.length });
  const [mdSel, setMdSel] = useState<Sel>({ start: initialBody.length, end: initialBody.length });
  const quietEdits = useRef<{ before: string; after: string; sel: Sel }[]>([]); // the panel's changes, for Undo
  const [menu, setMenu] = useState<{ at: { x: number; y: number }; sel: Sel } | null>(null);
  const field = () => (Platform.OS === 'web' ? (inputRef.current as unknown as HTMLTextAreaElement | null) : null);
  const put = (edit: Edit, quiet = false) => {
    const el = field();
    const was = selRef.current;
    selRef.current = edit.sel;
    setMdSel(edit.sel);
    if (quiet) {
      // A panel has the keyboard's place: change the text without the focus, which would bring the keyboard back.
      const before = bodyRef.current;
      const after = apply(before, edit);
      quietEdits.current.push({ before, after, sel: was });
      onChange(after);
      setCursor(edit.sel.end);
      return;
    }
    if (!(el && applyToField(el, edit))) {
      onChange(apply(bodyRef.current, edit));
      setSelection(edit.sel);
      setTimeout(() => setSelection(undefined), 0);
    }
    setCursor(edit.sel.end);
  };
  const runFormat = (cmd: FormatCmd, s: Sel = selRef.current, quiet = false) => {
    const el = field();
    const text = bodyRef.current;
    if (cmd === 'undo') {
      const last = quietEdits.current.at(-1);
      if (last?.after === text) {
        quietEdits.current.pop();
        selRef.current = last.sel;
        setMdSel(last.sel);
        onChange(last.before);
        setCursor(last.sel.end);
      } else if (el) {
        el.focus();
        document.execCommand?.('undo');
      }
    } else if (cmd === 'selectAll') {
      el?.focus();
      el?.select();
    } else if (cmd === 'copy' || cmd === 'cut') {
      const part = text.slice(s.start, s.end);
      if (!part) return;
      void Clipboard.setStringAsync(part).catch(() => undefined);
      if (cmd === 'cut') put({ from: s.start, to: s.end, insert: '', sel: { start: s.start, end: s.start } });
      else el?.focus();
    } else if (cmd === 'paste') {
      void Clipboard.getStringAsync()
        .then((clip) => {
          const at = s.start + clip.length;
          if (clip) put({ from: s.start, to: s.end, insert: clip, sel: { start: at, end: at } });
        })
        .catch((e) => console.warn('Pasting failed', e));
    } else {
      const edit = runCommand(text, s, cmd);
      if (edit) put(edit, quiet);
    }
  };
  const formatRef = useRef(runFormat);
  useEffect(() => {
    formatRef.current = runFormat;
  });
  useEffect(() => {
    const el = Platform.OS === 'web' && !showRich ? (inputRef.current as unknown as HTMLTextAreaElement | null) : null;
    if (!el || typeof el.addEventListener !== 'function') return;
    return listenForFormatting(el, {
      enabled: () => true,
      onMenu: (at, sel) => setMenu({ at, sel }),
      onFormat: (cmd, sel) => formatRef.current(cmd, sel),
    });
  }, [showRich]);

  // --- The phone's format bar (pick A, 22 Dec): above the keyboard while the text is typed in; its panel
  // (Aa, colours, insert) takes the keyboard's place, so the text loses the focus but keeps its selection.
  const windowWidth = useWindowSize().width;
  const phoneLike = isPhoneLike(windowWidth);
  // The column stands beside the text where the editor itself is wide enough (Notes shows it beside a list).
  // Until it is measured: a page of its own has the window's width, the one in Notes less.
  const [measured, setMeasured] = useState<number | null>(null);
  const inColumn = usePane() !== null; // beside a list there is no third column
  const side = !page && !inColumn && (measured ?? windowWidth - (toolbarInHeader ? 100 : 480)) >= SIDE_MIN;
  const homeBar = useWebAppInsets().bottom;
  const [typing, setTyping] = useState(false);
  const [panel, setPanel] = useState<BarPanel | null>(null);
  const [richState, setRichState] = useState<BarState>(NO_FORMAT);
  const [barHeight, setBarHeight] = useState(BAR_ONLY);
  const barOn = phoneLike && !viewOnly && (typing || panel !== null);
  const keyboard = useKeyboardInset(barOn && panel === null);
  // With the keyboard or a panel up little is left of the page: the section, tags and links make room for the
  // text until typing ends (kept over the moment between the two, so the text doesn't jump).
  const [tight, setTight] = useState(false);
  if (barOn && !tight && (keyboard > 0 || panel !== null)) setTight(true);
  if (!barOn && tight) setTight(false);
  const mdState: BarState = {
    lineStyle: lineStyleAt(body, cursor ?? body.length),
    marks: marksOn(body, mdSel),
    colors: colorsAt(body, mdSel),
    empty: mdSel.start === mdSel.end,
  };
  const focusText = () => {
    if (showRich) return richRef.current?.focus();
    const el = field();
    if (!el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(selRef.current.start, selRef.current.end);
    revealCursor(el, selRef.current.end);
  };
  const openPanel = (next: BarPanel | null) => {
    if (next === null) return focusText(); // the keyboard comes back; the focus closes the panel
    const el = field();
    if (!showRich && el && panel === null) {
      selRef.current = { start: el.selectionStart, end: el.selectionEnd };
      setMdSel(selRef.current);
    }
    setPanel(next);
    if (showRich) richRef.current?.blur();
    else inputRef.current?.blur();
  };
  const pickFromBar = (cmd: FormatCmd) => {
    const quiet = panel !== null && !wantsKeyboard(cmd);
    if (!quiet) setPanel(null);
    if (showRich) return richRef.current?.exec(JSON.stringify(cmd), quiet);
    const el = field();
    // Read the selection from the field itself while it has the focus: its last event may be behind.
    const sel = panel === null && el ? { start: el.selectionStart, end: el.selectionEnd } : selRef.current;
    runFormat(cmd, sel, quiet);
  };
  const onTyping = (on: boolean) => {
    setTyping(on);
    if (on) setPanel(null);
  };
  // Typing somewhere else (the title, search) ends the panel.
  useEffect(() => {
    if (panel === null || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const away = (e: FocusEvent) => {
      const el = e.target as HTMLElement;
      if (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) setPanel(null);
    };
    document.addEventListener('focusin', away);
    return () => document.removeEventListener('focusin', away);
  }, [panel]);
  // The bar's height is measured a moment after a panel closes; until then don't count the panel and the keyboard.
  const panelText = panel === null ? null : body; // a panel's change sends the Markdown field to its end
  const room = barOn ? keyboard + (panel ? barHeight : Math.min(barHeight, BAR_ONLY)) : 0;
  useEffect(() => {
    const el = room && !showRich && Platform.OS === 'web' ? (inputRef.current as unknown as HTMLTextAreaElement | null) : null;
    if (!el || typeof el.setSelectionRange !== 'function') return;
    // A moment later: a tap gives the field the focus before it puts the cursor there.
    const timer = setTimeout(() => revealCursor(el, document.activeElement === el ? el.selectionEnd : selRef.current.end), REVEAL_DELAY);
    return () => clearTimeout(timer);
  }, [room, showRich, panelText]);

  // On the web Rich text, Markdown and Delete are in the page's menu (owner, 24 Dec); the phone app has none.
  const web = Platform.OS === 'web';
  const toolbar = (!web || viewOnly || page?.tools) && (
    <View style={styles.tools}>
      {viewOnly ? (
        <View style={styles.viewOnly}>
          <SymbolView
            name={{ ios: locked ? 'lock' : 'eye', android: locked ? 'lock' : 'visibility', web: locked ? 'lock' : 'visibility' } as never}
            tintColor={t.mute}
            size={15}
          />
          <Text style={[t.type.small, { color: t.mute }]}>{locked ? 'Editing locked' : 'Read only'}</Text>
        </View>
      ) : web ? null : (
        <Segmented size="small" accessibilityLabel="Editor mode" options={MODES} value={mode} onChange={showAs} />
      )}
      {page?.tools}
      {!web && onDeleted && !locked && !page && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete note"
          hitSlop={8}
          onPress={onDelete}
          style={({ pressed }) => [styles.trash, shrink(pressed)]}
        >
          <SymbolView name={{ ios: 'trash', android: 'delete', web: 'delete' } as never} tintColor={t.danger} size={20} />
        </Pressable>
      )}
    </View>
  );

  return (
    <View
      testID="note-editor"
      {...paper}
      onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}
      style={[styles.flex, { backgroundColor: t.paper, paddingBottom: room }]}
    >
      {/* The web has no header strip (a floating back pill instead): the toolbar keeps its own row there. */}
      {toolbarInHeader && Platform.OS !== 'web' ? (
        <Stack.Screen options={{ headerRight: () => toolbar }} />
      ) : toolbar ? (
        <View style={[styles.toolbarRow, { borderColor: t.line }, web && styles.quietRow]}>{toolbar}</View>
      ) : null}
      {saveFailed && (
        <View style={[styles.banner, { backgroundColor: t.glass2, borderColor: t.danger }]}>
          <Text style={{ color: t.danger, fontWeight: '600' }}>Not saved</Text>
        </View>
      )}
      {notice && (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Dismiss"
          onPress={() => setNotice(null)}
          style={[styles.banner, { backgroundColor: t.glass2, borderColor: t.line }]}
        >
          <Text style={{ color: t.ink }}>{notice}</Text>
        </Pressable>
      )}
      {properties && <NoteProperties rec={record} index={index} onClose={() => setProperties(false)} />}
      {/* The text keeps its place in the tree when the window is resized, so nothing typed or selected is lost. */}
      <View style={[styles.flex, side && styles.sideBySide]}>
        <View testID="note-head" style={tight && styles.away} {...(!page && NOT_PRINTED)}>
          {page ? (
            <PageHead head={page.head} viewOnly={viewOnly} onDelete={onDelete} />
          ) : (
            <NoteAside content={content} body={body} index={index} side={side}>
              <SectionPicker localId={localId} content={content} />
              <TagRow localId={localId} content={content} index={index} readOnly={viewOnly} />
            </NoteAside>
          )}
        </View>
        {showRich ? (
          <View style={styles.flex}>
            <Suspense fallback={null}>
              <RichEditor
                ref={richRef}
                dom={{ style: { flex: 1 } }}
                value={retitleLinks(body, (id) => byId.get(id)?.title ?? null)}
                docKey={docKey}
                editable={!viewOnly}
                textSize={page?.textSize}
                dark={t.dark}
                palette={{ ink: t.ink, mute: t.mute, link: t.link, line: t.line, glass: t.glass2, accent: t.fill, code: t.glass2 }}
                onChange={onChange}
                onMenu={setRichMenu}
                onOpenLink={onLink}
                onLinkQuery={setRichQuery}
                onFocusChange={onTyping}
                onState={phoneLike ? setRichState : undefined}
                hold={panel !== null}
                onLinkKey={(key) =>
                  onKeyPress({ nativeEvent: { key: { up: 'ArrowUp', down: 'ArrowDown', enter: 'Enter', escape: 'Escape' }[key] } })
                }
              />
            </Suspense>
            {picking && <LinkPicker choices={choices} query={picking.query} highlight={highlight} onPick={pick} onNew={pickNew} />}
            {!page && !tight && (
              <View {...NOT_PRINTED}>
                <LinkedFrom id={myId} index={index} onOpen={onOpenNote} />
              </View>
            )}
            {richMenu && (
              <FormatMenu
                at={{ x: richMenu.x, y: richMenu.y }}
                lineStyle={richMenu.lineStyle}
                colors={richMenu.colors}
                onPick={(cmd) => setTimeout(() => richRef.current?.exec(JSON.stringify(cmd)), 0)}
                onClose={() => setRichMenu(null)}
              />
            )}
          </View>
        ) : (
          <View style={styles.flex}>
            <TextInput
              multiline
              value={body}
              onChangeText={onChange}
              ref={inputRef}
              selection={selection}
              onFocus={() => onTyping(true)}
              onBlur={() => setTyping(false)}
              onSelectionChange={(e) => {
                selRef.current = e.nativeEvent.selection;
                setMdSel(e.nativeEvent.selection);
                setCursor(e.nativeEvent.selection.end);
              }}
              inputAccessoryViewID={Platform.OS === 'ios' ? FORMAT_BAR_ID : undefined}
              onKeyPress={onKeyPress as never}
              placeholder="Write in Markdown…"
              placeholderTextColor={t.mute}
              textAlignVertical="top"
              style={[styles.input, { color: t.ink }, !!page?.textSize && { fontSize: page.textSize, lineHeight: page.textSize * 1.5 }]}
            />
            {picking && <LinkPicker choices={choices} query={picking.query} highlight={highlight} onPick={pick} onNew={pickNew} />}
            {!page && !tight && (
              <View {...NOT_PRINTED}>
                <LinkedFrom id={myId} index={index} onOpen={onOpenNote} />
              </View>
            )}
            {menu && (
              <FormatMenu
                at={menu.at}
                lineStyle={lineStyleAt(body, menu.sel.start)}
                colors={colorsAt(body, menu.sel)}
                onPick={(cmd) => {
                  // After the menu has closed: while it is open it keeps the focus, and the text field
                  // would ignore the selection the command sets.
                  const sel = menu.sel;
                  setTimeout(() => runFormat(cmd, sel), 0);
                }}
                onClose={() => setMenu(null)}
              />
            )}
            {Platform.OS === 'ios' ? (
              <InputAccessoryView nativeID={FORMAT_BAR_ID}>
                <FormatRow lineStyle={lineStyleAt(body, cursor ?? body.length)} onPick={(cmd) => runFormat(cmd)} />
              </InputAccessoryView>
            ) : (
              Platform.OS !== 'web' && <FormatRow lineStyle={lineStyleAt(body, cursor ?? body.length)} onPick={(cmd) => runFormat(cmd)} />
            )}
          </View>
        )}
      </View>
      {isNote && !viewOnly && !body.trim() && !picking && (
        <View {...NOT_PRINTED}>
          <TemplateChips onPick={startWith} />
        </View>
      )}
      {barOn && (
        <FormatBar
          state={showRich ? richState : mdState}
          panel={panel}
          onPanel={openPanel}
          onPick={pickFromBar}
          onHide={() => {
            setPanel(null);
            if (showRich) richRef.current?.blur();
            else inputRef.current?.blur();
          }}
          bottom={keyboard}
          foot={homeBar}
          onHeight={setBarHeight}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  away: { display: 'none' },
  sideBySide: { flexDirection: 'row' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tools: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  toolbarRow: { paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  quietRow: { borderBottomWidth: 0, paddingBottom: 0 },
  trash: { padding: 6 },
  viewOnly: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  banner: {
    marginHorizontal: 12,
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  input: { ...NO_OUTLINE, flex: 1, padding: 16, fontSize: 16, lineHeight: 24 },
});
