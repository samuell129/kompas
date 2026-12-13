// Reading and writing one review from a screen (spec 8.16). Opening a review writes nothing; the
// file appears the first time something is typed or ticked.
import { useMemo } from 'react';
import { useIndex } from '../data/useIndex';
import { useReviews } from '../notes/NotesContext';
import { useFixedWriter, type FixedWriter } from '../model/useFixedWriter';
import { reviewPath } from './reviews';

const COMMON = new Set(['id', 'type', 'created', 'updated', 'tags']);

/** The review's own fields, or null when it has no file yet. */
export function useReview(key: string): Record<string, unknown> | null {
  const fields = useIndex((ix) => ix.byPath(reviewPath(key))?.fields ?? null);
  return useMemo(() => (fields ? Object.fromEntries(Object.entries(fields).filter(([k]) => !COMMON.has(k))) : null), [fields]);
}

export function useReviewWriter(key: string): FixedWriter {
  const reviews = useReviews();
  return useFixedWriter(reviews.update, key, 'review');
}
