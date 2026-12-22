/**
 * Asks the browser to keep Kompas's data: without it, a browser short of space (or an iPhone after weeks
 * without a visit) may delete it, with changes that never reached OneDrive. Browsers answer by themselves;
 * Firefox asks the person once. Nothing happens where it isn't supported.
 */
export async function keepStorage(): Promise<void> {
  const s = (globalThis as { navigator?: { storage?: StorageManager } }).navigator?.storage;
  try {
    if (s?.persist && !(await s.persisted?.())) await s.persist();
  } catch {
    /* not allowed here: OneDrive still holds everything synced */
  }
}
