// The shared settings, read live from .kompas/settings.md through the index.
import { useIndex } from '../data/useIndex';
import { SETTINGS_PATH, readSettings, type SharedSettings } from './sharedSettings';

export function useSharedSettings(): SharedSettings {
  return useIndex((ix) => readSettings(ix.byPath(SETTINGS_PATH)?.fields ?? null));
}
