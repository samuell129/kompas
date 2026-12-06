import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';
import { getStore, type Store } from '../store';
import { createNotesService, getDeviceTag } from './notesService';

export type NotesService = ReturnType<typeof createNotesService>;
export interface NotesContextValue {
  store: Store;
  service: NotesService;
  deviceTag?: string;
}

const NotesContext = createContext<NotesContextValue | null>(null);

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
  if (!ctx) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {error ? <Text>{`Could not open the notes store: ${error}`}</Text> : <ActivityIndicator />}
      </View>
    );
  }
  return <NotesContext.Provider value={ctx}>{children}</NotesContext.Provider>;
}

function useCtx(): NotesContextValue {
  const c = useContext(NotesContext);
  if (!c) throw new Error('NotesProvider is missing');
  return c;
}

export const useNotesService = () => useCtx().service;
export const useNotesStore = () => useCtx().store;
export const useNotesDeviceTag = () => useCtx().deviceTag ?? 'unknown';
