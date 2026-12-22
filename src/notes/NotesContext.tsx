import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';
import { getStore, type Store } from '../store';
import { createNotesService, getDeviceTag } from './notesService';
import { createFileIndex, type FileIndex } from '../data/fileIndex';
import { createDayService } from '../days/days';
import { createSettingsService } from '../settings/sharedSettings';
import { createRecordService } from '../records/records';
import { createReviewService } from '../reviews/reviews';

export type NotesService = ReturnType<typeof createNotesService>;
export type DayService = ReturnType<typeof createDayService>;
export type SettingsService = ReturnType<typeof createSettingsService>;
export type RecordService = ReturnType<typeof createRecordService>;
export type ReviewService = ReturnType<typeof createReviewService>;

export interface NotesContextValue {
  store: Store;
  service: NotesService;
  deviceTag?: string;
  // Created from `store` when not given (tests usually pass only store + service).
  index?: FileIndex;
  days?: DayService;
  settings?: SettingsService;
  records?: RecordService;
  reviews?: ReviewService;
  /** The decrypted private notes: nothing of them may be saved anywhere else. */
  inPrivate?: boolean;
}

type FullValue = Required<Omit<NotesContextValue, 'deviceTag' | 'inPrivate'>> & Pick<NotesContextValue, 'deviceTag' | 'inPrivate'>;

const NotesContext = createContext<FullValue | null>(null);

// One store + one service instance for the whole app (the service's mutation lock is per instance).
export function NotesProvider({ value, children }: { value?: NotesContextValue; children: ReactNode }) {
  const [state, setState] = useState<NotesContextValue | null>(value ?? null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (value) return;
    let cancelled = false;
    (async () => {
      const store = await getStore();
      const tag = await getDeviceTag(store, Platform.OS === 'web' ? 'web' : 'ios');
      if (!cancelled) setState({ store, service: createNotesService(store, tag), deviceTag: tag });
    })().catch((e) => {
      if (!cancelled) setError(String(e?.message ?? e));
    });
    return () => {
      cancelled = true;
    };
  }, [value]);

  const ctx = value ?? state;
  const full = useMemo<FullValue | null>(
    () =>
      ctx && {
        ...ctx,
        index: ctx.index ?? createFileIndex(ctx.store),
        days: ctx.days ?? createDayService(ctx.store, undefined, ctx.deviceTag),
        settings: ctx.settings ?? createSettingsService(ctx.store),
        records: ctx.records ?? createRecordService(ctx.store, undefined, ctx.deviceTag),
        reviews: ctx.reviews ?? createReviewService(ctx.store, undefined, ctx.deviceTag),
      },
    [ctx],
  );
  if (!full) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {error ? <Text>{`Could not open the notes store: ${error}`}</Text> : <ActivityIndicator />}
      </View>
    );
  }
  return <NotesContext.Provider value={full}>{children}</NotesContext.Provider>;
}

function useCtx(): FullValue {
  const c = useContext(NotesContext);
  if (!c) throw new Error('NotesProvider is missing');
  return c;
}

export const useNotesService = () => useCtx().service;
/** The notes, or null outside a NotesProvider (for chrome like the sidebar that also renders alone). */
export const useMaybeNotes = () => useContext(NotesContext);
export const useNotesStore = () => useCtx().store;
export const useInPrivate = () => useCtx().inPrivate === true;
export const useNotesDeviceTag = () => useCtx().deviceTag ?? 'unknown';
export const useFileIndex = () => useCtx().index;
export const useDays = () => useCtx().days;
export const useSettings = () => useCtx().settings;
export const useRecordService = () => useCtx().records;
export const useReviews = () => useCtx().reviews;
