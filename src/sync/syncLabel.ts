import type { SyncStatusState } from './syncStatus';

/** The sync status: its words and whether it is fine, needs nothing, or needs you. */
export function syncLabel(s: Pick<SyncStatusState, 'status' | 'conflicts'> & Partial<SyncStatusState>): {
  text: string;
  tone: 'good' | 'quiet' | 'bad';
} {
  if (s.conflicts > 0) return { text: `${s.conflicts} ${s.conflicts === 1 ? 'conflict' : 'conflicts'}`, tone: 'bad' };
  switch (s.status) {
    case 'ok':
      return { text: 'Synced', tone: 'good' };
    case 'syncing':
      return { text: 'Syncing…', tone: 'quiet' };
    case 'offline':
      return { text: 'Offline', tone: 'quiet' };
    case 'signed-out':
      return { text: 'Signed out', tone: 'bad' };
    case 'error':
      return { text: 'Sync error', tone: 'bad' };
    default:
      return { text: 'Not synced yet', tone: 'quiet' };
  }
}
