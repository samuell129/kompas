// A page's own actions for the page menu (layout C, owner's pick 17 Dec): the page calls
// usePageActions('Books', [...]) and the ⋮ menu shows them first, under the page's name. Each
// frame (PcFrame, TabScreen) has its own list, since the page under an open one stays loaded. In a frame the newest
// wins; leaving it takes its actions away.
import { createContext, createElement, useContext, useEffect, useId, useState, useSyncExternalStore, type ReactNode } from 'react';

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
let stack: { id: number; frame: string; part: Part; group: PageGroup }[] = [];
let current = new Map<string, PageGroup>();
let nextId = 1;
const listeners = new Set<() => void>();

export const FrameContext = createContext('');

/** One frame with a page and its menu: the menu shows only what this page offers. */
export function PageActionsScope({ children }: { children: ReactNode }) {
  return createElement(FrameContext.Provider, { value: useId() }, children);
}

function changed() {
  current = new Map();
  for (const frame of new Set(stack.map((e) => e.frame))) {
    const newest = (part: Part) => stack.findLast((e) => e.frame === frame && e.part === part)?.group;
    const page = newest('page');
    const head = newest('head');
    current.set(frame, { title: (page ?? head)!.title, actions: [...(head?.actions ?? []), ...(page?.actions ?? [])] });
  }
  listeners.forEach((l) => l());
}

export function usePageActions(title: string, actions: PageAction[], part: Part = 'page') {
  const [id] = useState(() => nextId++);
  const frame = useContext(FrameContext);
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
    if (at >= 0) stack = stack.map((e, i) => (i === at ? { id, frame, part, group } : e));
    else stack = [...stack, { id, frame, part, group }];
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
  const frame = useContext(FrameContext);
  const mine = () => current.get(frame) ?? null;
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    mine,
    mine,
  );
}
