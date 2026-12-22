import { newUlid } from './note';
import type { FileRecord } from './types';

/** What sync knows about a file that OneDrive does not have (yet, or any more). */
export const NOT_SYNCED = { driveItemId: null, baseContent: null, remoteETag: null, remoteCTag: null, pendingRename: null };

/** A new file made on this device, for the next sync to upload. */
export const newFile = (path: string, content: string, localId: string = newUlid()): FileRecord => ({
  ...NOT_SYNCED,
  localId,
  path,
  content,
  dirty: true,
  deleted: false,
});
