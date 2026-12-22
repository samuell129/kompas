// The note templates as saved, live, and the ways to change them.
import { useMemo } from 'react';
import { useIndex } from '../data/useIndex';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useNotesStore, useSettings } from './NotesContext';
import { createTemplates, TEMPLATES_FOLDER, templatesOf } from './templates';

export function useTemplates() {
  const store = useNotesStore();
  const settings = useSettings();
  const own = useSharedSettings().templatesOwn;
  const entries = useIndex((ix) => ix.inFolder(TEMPLATES_FOLDER));
  const list = useMemo(() => templatesOf(entries, own), [entries, own]);
  const actions = useMemo(() => {
    const files = createTemplates(store);
    // The list becomes the owner's with its first change; from then on an empty one stays empty.
    const begin = async () => {
      if ((await settings.get()).templatesOwn) return;
      await files.start();
      await settings.update({ templatesOwn: true });
    };
    return {
      /** Saves a note's text as a template; returns what Undo does. */
      save: async (body: string, tags: string[]) => {
        await begin();
        return files.save(body, tags, true);
      },
      /** A new empty template; returns its file. */
      add: async () => {
        await begin();
        return files.add();
      },
      /** The file behind a template of the list, written first if it is still a starter. */
      fileOf: async (key: string) => {
        await begin();
        return files.find(key);
      },
      reorder: async (keys: string[]) => {
        await begin();
        const ids = await Promise.all(keys.map((k) => files.find(k)));
        await files.reorder(ids.flatMap((r) => r?.localId ?? []));
      },
    };
  }, [store, settings]);
  return { list, ...actions };
}
