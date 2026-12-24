// A page's own actions for the page menu (layout C, owner's pick 17 Dec): the page calls
// usePageActions('Books', [...]) and the ⋮ menu shows them first, under the page's name. The newest
// page on screen wins; leaving it takes its actions away.
import { useEffect, useState, useSyncExternalStore } from 'react';

export interface PageAction {
  label: string;
  /** [web/Android Material name, iOS SF Symbol name] */
  icon: [string, string];
  onPress?: () => void;
  /** On the phone a button of its own beside the ⋯, for what is used often. */
  top?: boolean;
  /** An option that is on gets a tick. */
  checked?: boolean;
  /** Red and last, for a delete. */
  danger?: boolean;
  /** A choice (Show ▸ All / Read …): pressing lists them, the current one ticked. */
  options?: readonly { value: string; label: string }[];
  value?: string;
  onChoose?: (value: string) => void;
}

export interface PageGroup {
  title: string;
  actions: PageAction[];
}

/** The page itself, and its header on the PC's sheet (PageHeader): the menu shows both as one list. */
type Part = 'head' | 'page';
let stack: { id: number; part: Part; group: PageGroup }[] = [];
let current: PageGroup | null = null;
let nextId = 1;
const listeners = new Set<() => void>();

function changed() {
  const newest = (part: Part) => stack.findLast((e) => e.part === part)?.group;
  const page = newest('page');
  const head = newest('head');
  const actions = [...(head?.actions ?? []), ...(page?.actions ?? [])];
  current = page || head ? { title: (page ?? head)!.title, actions } : null;
  listeners.forEach((l) => l());
}

export function usePageActions(title: string, actions: PageAction[], part: Part = 'page') {
  const [id] = useState(() => nextId++);
  // Kept up to date on every render, so the menu always calls the page's newest handlers.
  useEffect(() => {
    // A header with no actions of its own leaves the menu to the page.
    if (part === 'head' && actions.length === 0) {
      if (!stack.some((e) => e.id === id)) return;
      stack = stack.filter((e) => e.id !== id);
      changed();
      return;
    }
    const group = { title, actions };
    const at = stack.findIndex((e) => e.id === id);
    if (at >= 0) stack = stack.map((e, i) => (i === at ? { id: e.id, part, group } : e));
    else stack = [...stack, { id, part, group }];
    changed();
  });
  useEffect(
    () => () => {
      stack = stack.filter((e) => e.id !== id);
      changed();
    },
    [id],
  );
}

export function usePageGroup(): PageGroup | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => current,
  );
}
