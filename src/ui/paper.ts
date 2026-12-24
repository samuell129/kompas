// Export to PDF (owner, 24 Dec 2026): a page says itself that it can be printed, and what of it. A page that says
// nothing (Home, Settings, lists, a private note) has no Export to PDF in its menu. printPaper.web.ts prints it.
import { useContext, useEffect, useId, useSyncExternalStore } from 'react';
import { FrameContext } from './pageActions';

export interface Paper {
  id: string;
  /** content: one thing to read (a recipe, a note), upright. whole: a page with columns (the calendar, a daily note, a
   *  review), on its side when it is wide. */
  kind: 'content' | 'whole';
  /** A part of a page with a menu item of its own (To buy on the Tasks page). */
  label?: string;
}

let papers: (Paper & { frame: string })[] = [];
let byFrame = new Map<string, Paper[]>();
const NONE: Paper[] = [];
const listeners = new Set<() => void>();

function set(next: typeof papers) {
  papers = next;
  byFrame = new Map([...new Set(papers.map((p) => p.frame))].map((f) => [f, papers.filter((p) => p.frame === f)]));
  listeners.forEach((l) => l());
}

/** Every page that can be printed, also those under the open one. */
export const allPapers = (): Paper[] => papers;

/** Goes onto the view to print: `<View {...usePaper('content')}>`. */
export function usePaper(kind: Paper['kind'], { on = true, label }: { on?: boolean; label?: string } = {}): object {
  const id = useId();
  const frame = useContext(FrameContext);
  useEffect(() => {
    if (!on) return;
    set([...papers, { id, frame, kind, label }]);
    return () => set(papers.filter((p) => p.id !== id));
  }, [id, frame, kind, label, on]);
  return on ? { dataSet: { paper: id } } : {};
}

/** What the open page can print, for its menu. */
export function usePapers(): Paper[] {
  const frame = useContext(FrameContext);
  const mine = () => byFrame.get(frame) ?? NONE;
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    mine,
    mine,
  );
}

/** Left out of a PDF: buttons, filters. */
export const NOT_PRINTED = { dataSet: { print: 'hide' } } as object;

// While a page is printed the app is in its light, plain look, whatever the device uses (appearance.tsx).
let printing = false;
const onPrinting = new Set<() => void>();
export function setPrinting(on: boolean) {
  printing = on;
  onPrinting.forEach((l) => l());
}
export const isPrinting = () => printing;
export const usePrinting = () =>
  useSyncExternalStore(
    (l) => {
      onPrinting.add(l);
      return () => onPrinting.delete(l);
    },
    isPrinting,
    () => false,
  );
