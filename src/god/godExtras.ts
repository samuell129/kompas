// Parts a God record kind adds below its fields on its screen (a song's Stage view, a setlist's songs,
// a lesson's plan, a KD event's teams). Each part's module registers itself here.
import type { Href } from 'expo-router';
import type { ReactNode } from 'react';
import type { IndexEntry } from '../data/fileIndex';

export type ExtraProps = {
  entry: IndexEntry;
  onOpen: (href: Href) => void;
  /** A song's large text to sing from. */
  stage?: { open: boolean; onClose: () => void };
  /** Read only or locked: shown without its controls. */ viewOnly?: boolean;
};
export const EXTRAS: Record<string, (p: ExtraProps) => ReactNode> = {};
